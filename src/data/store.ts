import type { Invite } from '../engine/link';
import { apply, createPlan, moveSample, settle, type NewPlan, type Outcome, type PlanEvent } from '../engine/plan';
import { deviceZone } from '../engine/time';
import type { Person, Plan } from '../engine/types';
import { EMPTY_BOOK, type Book, type Repository, type Settings } from './repository';
import { SAMPLE_PEOPLE, samplePlans } from './samples';

export interface State extends Book {
  status: 'loading' | 'ready' | 'unreadable';
  /** The last write did not go through. What is on screen may be lost on restart. */
  unsaved: boolean;
}

export type JoinOutcome = { ok: true; planId: string } | { ok: false; why: 'closed' | 'already-here' | 'no-name' };

const NAME_MAX = 24;
export const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX);

export function createStore(repo: Repository, clock: () => number = Date.now) {
  let state: State = { ...EMPTY_BOOK, status: 'loading', unsaved: false };
  const listeners = new Set<() => void>();
  let count = 0;
  const newId = (kind: string) => `${kind}-${clock().toString(36)}-${(count++).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

  const emit = () => listeners.forEach((l) => l());
  let writing: Promise<void> = Promise.resolve();

  function set(patch: Partial<State>, persist = true) {
    state = { ...state, ...patch };
    emit();
    if (!persist) return;
    const { me, people, plans, settings } = state;
    writing = writing
      .then(() => repo.save({ me, people, plans, settings }))
      .then(
        () => {
          if (state.unsaved) set({ unsaved: false }, false);
        },
        () => set({ unsaved: true }, false),
      );
  }

  const replace = (plan: Plan) => set({ plans: state.plans.map((p) => (p.id === plan.id ? plan : p)) });

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Resolves when everything written so far has landed. For tests. */
    flush: () => writing,

    async start() {
      try {
        const book = await repo.load();
        set({ ...(book ?? EMPTY_BOOK), status: 'ready' }, false);
        this.settleAll();
      } catch {
        set({ status: 'unreadable' }, false);
      }
    },

    async wipe() {
      await repo.clear().catch(() => undefined);
      set({ ...EMPTY_BOOK, status: 'ready', unsaved: false }, false);
    },

    /** Lets deadlines fall. Called on a timer and whenever the app wakes. */
    settleAll() {
      const now = clock();
      const plans = state.plans.map((p) => settle(p, now));
      if (plans.some((p, i) => p !== state.plans[i])) set({ plans });
    },

    onboard(name: string, withSamples: boolean) {
      const me: Person = { id: 'me', name: cleanName(name) || 'You' };
      set({
        me,
        people: withSamples ? SAMPLE_PEOPLE : [],
        plans: withSamples ? samplePlans(me, clock(), deviceZone()) : [],
      });
    },

    rename(id: string, name: string) {
      const clean = cleanName(name);
      if (!clean) return false;
      const fix = (p: Person) => (p.id === id ? { ...p, name: clean } : p);
      set({
        me: state.me && fix(state.me),
        people: state.people.map(fix),
        plans: state.plans.map((p) => ({ ...p, people: p.people.map(fix) })),
      });
      return true;
    },

    addPerson(name: string): Person | null {
      const clean = cleanName(name);
      if (!clean) return null;
      const person = { id: newId('person'), name: clean };
      set({ people: [person, ...state.people] });
      return person;
    },

    /** Takes someone off your list. Plans they are already in keep their name. */
    removePerson(id: string) {
      set({ people: state.people.filter((p) => p.id !== id) });
    },

    wrap(input: Omit<NewPlan, 'id' | 'wrapperId' | 'people' | 'sample'> & { friends: Person[] }): Plan {
      const { friends, ...rest } = input;
      if (!state.me) throw new Error('nobody is here yet');
      const plan = createPlan(
        {
          ...rest,
          id: newId('plan'),
          people: [state.me, ...friends],
          wrapperId: state.me.id,
          sample: friends.some((f) => f.sample),
        },
        clock(),
      );
      set({ plans: [plan, ...state.plans] });
      return plan;
    },

    act(planId: string, event: PlanEvent): Outcome | null {
      const plan = state.plans.find((p) => p.id === planId);
      if (!plan) return null;
      const outcome = apply(plan, event, clock());
      if (outcome.plan !== plan) replace(outcome.plan);
      return outcome;
    },

    moveSample(planId: string, to: 'deadline' | 'day' | 'after') {
      const plan = state.plans.find((p) => p.id === planId);
      if (plan) replace(moveSample(plan, to, clock()));
    },

    throwAway(planId: string) {
      set({ plans: state.plans.filter((p) => p.id !== planId) });
    },

    accept(invite: Invite, asPersonId: string): JoinOutcome {
      if (!state.me) return { ok: false, why: 'no-name' };
      if (state.plans.some((p) => p.id === invite.id)) return { ok: false, why: 'already-here' };
      if (invite.deadline <= clock()) return { ok: false, why: 'closed' };
      const me = state.me;
      const swap = (id: string) => (id === asPersonId ? me.id : id === me.id ? `${invite.id}-${id}` : id);
      const people = invite.people.map((p) => (p.id === asPersonId ? me : { id: swap(p.id), name: p.name }));
      const made = createPlan({ ...invite, people, wrapperId: swap(invite.wrapperId) }, clock());
      const { plan } = apply(made, { type: 'hand-out' }, clock());
      set({ plans: [plan, ...state.plans] });
      return { ok: true, planId: plan.id };
    },

    changeSettings(patch: Partial<Settings>) {
      set({ settings: { ...state.settings, ...patch } });
    },

    loadSamples() {
      if (!state.me) return;
      const fresh = samplePlans(state.me, clock(), deviceZone());
      const ids = new Set(fresh.map((p) => p.id));
      const names = new Set(state.people.map((p) => p.id));
      set({
        plans: [...fresh, ...state.plans.filter((p) => !ids.has(p.id))],
        people: [...state.people, ...SAMPLE_PEOPLE.filter((p) => !names.has(p.id))],
      });
    },

    clearSamples() {
      set({ plans: state.plans.filter((p) => !p.sample), people: state.people.filter((p) => !p.sample) });
    },
  };
}

export type Store = ReturnType<typeof createStore>;

import type { Invite } from '../engine/link';
import { apply, createPlan, moveSample, settle, type NewPlan, type Outcome, type PlanEvent } from '../engine/plan';
import { deviceZone } from '../engine/time';
import type { Person, Plan } from '../engine/types';
import { planFrom, type Answer, type Ask, type Card } from '../engine/wire';
import { EMPTY_BOOK, type Book, type Repository, type Settings } from './repository';
import { SAMPLE_PEOPLE, samplePlans } from './samples';
import type { Got, Remote } from './server';

export interface State extends Book {
  status: 'loading' | 'ready' | 'unreadable';
  /** The last write did not go through. What is on screen may be lost on restart. */
  unsaved: boolean;
  /** What is happening between this phone and the server, by plan. Never saved. */
  net: Record<string, Net>;
}

export interface Net {
  busy?: 'hand-out' | 'pull' | 'let-go' | 'list';
  /** The last thing asked did not go through. */
  trouble?: 'offline' | 'gone' | 'failed';
}

export type JoinOutcome = { ok: true; planId: string } | { ok: false; why: 'closed' | 'already-here' | 'no-name' };

const NAME_MAX = 24;
export const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX);

export function createStore(repo: Repository, clock: () => number = Date.now, remote: Remote | null = null) {
  let state: State = { ...EMPTY_BOOK, status: 'loading', unsaved: false, net: {} };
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
  const find = (planId: string) => state.plans.find((p) => p.id === planId);
  const setNet = (planId: string, net: Net) => set({ net: { ...state.net, [planId]: net } }, false);

  /** How far the server's clock is ahead of this phone's. */
  let skew = 0;
  /** Ties that have been announced and are waiting for their moment. */
  const waiting = new Map<string, ReturnType<typeof setTimeout>>();
  /** Plans that had news while we were mid question. */
  const missed = new Set<string>();

  function land(planId: string, answer: Answer) {
    waiting.delete(planId);
    const before = find(planId);
    if (!before?.shared || !state.me) return;
    const next = planFrom(answer, before.shared.token, state.me, planId, before);
    if (JSON.stringify(next) !== JSON.stringify(before)) replace(next);
  }

  /** Takes in an answer. News of a tie is held until the instant every phone shows it. */
  function receive(planId: string, answer: Answer) {
    if (waiting.has(planId)) return;
    const before = find(planId);
    if (!before) return;
    const wait = answer.tiesAt === null ? 0 : answer.tiesAt - (clock() + skew);
    if (before.state === 'pulling' && answer.state === 'tied' && wait > 0 && wait < 5000) {
      waiting.set(planId, setTimeout(() => land(planId, answer), wait));
    } else land(planId, answer);
  }

  function settleGot(planId: string, got: Got<Answer>): boolean {
    if (got.ok) {
      setNet(planId, {});
      receive(planId, got.value);
      return true;
    }
    const plan = find(planId);
    if (got.why === 'not-found' && plan?.state === 'pulling' && clock() >= plan.deadline) {
      // The server forgets a plan that never tied. A tied one it keeps for a week after.
      replace({ ...plan, state: 'expired', endReason: 'deadline', endedAt: plan.deadline, pulled: [] });
      setNet(planId, {});
    } else setNet(planId, { trouble: got.why === 'offline' ? 'offline' : got.why === 'not-found' ? 'gone' : 'failed' });
    return false;
  }

  /** Sends one ask, showing the result straight away and taking it back if it does not arrive. */
  async function ask(plan: Plan, what: Ask): Promise<void> {
    if (!remote || !plan.shared || !state.me) return;
    const { code, token } = plan.shared;
    const me = state.me.id;
    const guess: Plan =
      what.type === 'pull' || what.type === 'let-go'
        ? plan.state === 'pulling'
          ? { ...plan, pulled: what.type === 'pull' ? [me] : [] }
          : plan
        : apply(plan, what, clock()).plan;
    if (guess !== plan) replace(guess);
    setNet(plan.id, { busy: what.type === 'pull' || what.type === 'let-go' ? what.type : 'list' });
    let got = await remote.act(code, token, what);
    // The reply may be older than the news we put aside, so ask how it stands now.
    if (missed.delete(plan.id) && got.ok) got = await remote.mine(code, token);
    const landed = settleGot(plan.id, got);
    const now = find(plan.id);
    // Still showing the guess, so put back what we know.
    if (!landed && now === guess) replace(plan);
  }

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
      set({ ...EMPTY_BOOK, status: 'ready', unsaved: false, net: {} }, false);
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

    /** Whether plans can be handed out through a server in this build. */
    online: remote !== null,

    /** Hands the ends out through the server. Resolves true once there is a link to send. */
    async handOut(planId: string): Promise<boolean> {
      const plan = find(planId);
      if (!remote || !plan || plan.state !== 'wrapped' || !state.me || state.net[planId]?.busy) return false;
      setNet(planId, { busy: 'hand-out' });
      const { title, place, startsAt, tz, deadline, paperTurn, people } = plan;
      const me = state.me;
      const names = [me, ...people.filter((p) => p.id !== me.id)].map((p) => p.name);
      const got = await remote.wrap({ title, place, startsAt, tz, deadline, paperTurn, names });
      const now = find(planId);
      if (!got.ok || !now || now.state !== 'wrapped') {
        setNet(planId, { trouble: !got.ok && got.why === 'offline' ? 'offline' : 'failed' });
        return false;
      }
      replace({ ...planFrom(got.value.answer, got.value.token, me, planId, now), paperHour: plan.paperHour });
      setNet(planId, {});
      return true;
    },

    look: (code: string): Promise<Got<Card>> => (remote ? remote.look(code) : Promise.resolve({ ok: false, why: 'offline' })),

    /** Takes one end of a plan that lives on the server. */
    async join(code: string, seat: string): Promise<{ ok: true; planId: string } | { ok: false; why: string }> {
      if (!remote || !state.me) return { ok: false, why: 'offline' };
      const here = state.plans.find((p) => p.shared?.code === code);
      if (here) return { ok: true, planId: here.id };
      const got = await remote.join(code, seat);
      if (!got.ok) return { ok: false, why: got.why };
      const plan = planFrom(got.value.answer, got.value.token, state.me, newId('plan'));
      set({ plans: [plan, ...state.plans] });
      return { ok: true, planId: plan.id };
    },

    /** Asks the server how a shared plan stands. */
    async refresh(planId: string): Promise<void> {
      const plan = find(planId);
      if (remote && plan?.shared && !state.net[planId]?.busy) settleGot(planId, await remote.mine(plan.shared.code, plan.shared.token));
    },

    /** Live news about a plan. Anything we are in the middle of asking comes first. */
    hear(planId: string, answer: Answer) {
      if (state.net[planId]?.busy) {
        missed.add(planId);
        return;
      }
      if (state.net[planId]?.trouble) setNet(planId, {});
      receive(planId, answer);
    },
    setSkew(ms: number) {
      skew = ms;
    },

    celebrate(planId: string) {
      const plan = find(planId);
      if (plan && !plan.celebrated) replace({ ...plan, celebrated: true });
    },

    act(planId: string, event: PlanEvent): Outcome | null {
      const plan = find(planId);
      if (!plan) return null;
      if (plan.shared) {
        if (event.type === 'pull') void ask(plan, { type: 'pull' });
        else if (event.type === 'let-go') void ask(plan, { type: 'let-go', quiet: plan.state === 'pulling' });
        else if (event.type === 'item-add' || event.type === 'item-toggle' || event.type === 'item-remove') void ask(plan, event);
        // Opening, keeping and clearing away happen on your own phone.
        if (event.type !== 'untie' && event.type !== 'keep' && event.type !== 'did-not-happen') return null;
      }
      const outcome = apply(plan, event, clock());
      if (outcome.plan !== plan) replace(outcome.plan);
      return outcome;
    },

    moveSample(planId: string, to: 'deadline' | 'day' | 'after') {
      const plan = find(planId);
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

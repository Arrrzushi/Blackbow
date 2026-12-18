import { dayNumber, HOUR, MINUTE, wallTime } from './time';
import { MAX_PEOPLE, MIN_PEOPLE, type ChecklistItem, type EndReason, type Person, type PersonId, type Plan } from './types';

export type PlanEvent =
  | { type: 'hand-out' }
  | { type: 'pull'; by: PersonId }
  | { type: 'let-go'; by: PersonId }
  | { type: 'untie'; by: PersonId }
  | { type: 'keep' }
  | { type: 'did-not-happen' }
  | { type: 'item-add'; id: string; text: string }
  | { type: 'item-toggle'; id: string }
  | { type: 'item-remove'; id: string };

export type Refusal =
  | 'not-in-plan'
  | 'wrong-state'
  | 'already-pulled'
  | 'not-pulled'
  | 'not-the-day-yet'
  | 'not-started-yet'
  | 'already-started'
  | 'empty-item'
  | 'no-such-item';

export type Outcome = { ok: true; plan: Plan } | { ok: false; plan: Plan; why: Refusal };

export interface NewPlan {
  id: string;
  title: string;
  place: string;
  startsAt: number;
  tz: string;
  deadline: number;
  people: Person[];
  wrapperId: PersonId;
  paperTurn?: number;
  sample?: boolean;
}

export function problemsWith(input: NewPlan, now: number): string[] {
  const problems: string[] = [];
  if (!input.title.trim()) problems.push('Say what the plan is.');
  if (input.people.length < MIN_PEOPLE) problems.push('Pick at least one friend.');
  if (input.people.length > MAX_PEOPLE) problems.push(`A ribbon has ${MAX_PEOPLE} ends at most.`);
  if (new Set(input.people.map((p) => p.id)).size !== input.people.length) problems.push('Someone is in here twice.');
  if (!input.people.some((p) => p.id === input.wrapperId)) problems.push('Whoever wraps it must be in it.');
  if (input.startsAt <= now) problems.push('That time has already passed.');
  if (input.deadline <= now) problems.push('The deadline has already passed.');
  if (input.deadline > input.startsAt) problems.push('The deadline must be before the plan starts.');
  return problems;
}

export function createPlan(input: NewPlan, now: number): Plan {
  const problems = problemsWith(input, now);
  if (problems.length > 0) throw new Error(problems.join(' '));
  return {
    id: input.id,
    title: input.title.trim(),
    place: input.place.trim(),
    startsAt: input.startsAt,
    tz: input.tz,
    deadline: input.deadline,
    people: input.people,
    wrapperId: input.wrapperId,
    paperTurn: input.paperTurn ?? 0,
    paperHour: wallTime(input.startsAt, input.tz).hour,
    state: 'wrapped',
    pulled: [],
    hourly: null,
    letGo: [],
    checklist: [],
    createdAt: now,
    ...(input.sample ? { sample: true } : {}),
  };
}

const onTheHour = (now: number) => Math.floor(now / HOUR) * HOUR;

function end(plan: Plan, reason: EndReason, at: number): Plan {
  // The pulls are deleted here, not hidden. After this nobody can look them up.
  return { ...plan, state: 'expired', endReason: reason, endedAt: at, pulled: [], hourly: null };
}

/**
 * Moves a plan forward to `now` with nobody touching it: the deadline falls,
 * or the hourly count catches up. Always run before applying an event.
 */
export function settle(plan: Plan, now: number): Plan {
  if (plan.state !== 'wrapped' && plan.state !== 'pulling') return plan;
  if (now >= plan.deadline) return end(plan, 'deadline', plan.deadline);
  if (plan.state === 'wrapped') return plan;
  const hour = onTheHour(now);
  if (plan.hourly && plan.hourly.at >= hour) return plan;
  return { ...plan, hourly: { at: hour, pulled: plan.pulled } };
}

export function isTheDay(plan: Plan, now: number): boolean {
  return dayNumber(now, plan.tz) >= dayNumber(plan.startsAt, plan.tz);
}

export function holders(plan: Plan): Person[] {
  return plan.people.filter((p) => !plan.letGo.includes(p.id));
}

export function apply(before: Plan, event: PlanEvent, now: number): Outcome {
  const plan = settle(before, now);
  const no = (why: Refusal): Outcome => ({ ok: false, plan, why });
  const yes = (next: Plan): Outcome => ({ ok: true, plan: next });
  const isIn = (id: PersonId) => plan.people.some((p) => p.id === id);

  switch (event.type) {
    case 'hand-out':
      if (plan.state !== 'wrapped') return no('wrong-state');
      return yes({ ...plan, state: 'pulling', hourly: { at: onTheHour(now), pulled: [] } });

    case 'pull': {
      if (!isIn(event.by)) return no('not-in-plan');
      if (plan.state === 'loosened') {
        if (!plan.letGo.includes(event.by)) return no('already-pulled');
        if (now >= plan.startsAt) return no('already-started');
        const letGo = plan.letGo.filter((id) => id !== event.by);
        return yes({ ...plan, letGo, state: letGo.length === 0 ? 'tied' : 'loosened' });
      }
      if (plan.state !== 'pulling') return no('wrong-state');
      if (plan.pulled.includes(event.by)) return no('already-pulled');
      const pulled = [...plan.pulled, event.by];
      if (pulled.length === plan.people.length) {
        return yes({ ...plan, state: 'tied', pulled: [], hourly: null });
      }
      return yes({ ...plan, pulled });
    }

    case 'let-go': {
      if (!isIn(event.by)) return no('not-in-plan');
      if (plan.state === 'pulling') {
        if (!plan.pulled.includes(event.by)) return no('not-pulled');
        return yes({ ...plan, pulled: plan.pulled.filter((id) => id !== event.by) });
      }
      if (plan.state !== 'tied' && plan.state !== 'loosened') return no('wrong-state');
      if (plan.letGo.includes(event.by)) return no('not-pulled');
      if (now >= plan.startsAt) return no('already-started');
      const next: Plan = { ...plan, state: 'loosened', letGo: [...plan.letGo, event.by] };
      // One person holding a ribbon is not a plan.
      return yes(holders(next).length < MIN_PEOPLE ? end(next, 'let-go', now) : next);
    }

    case 'untie':
      if (!isIn(event.by)) return no('not-in-plan');
      if (plan.state !== 'tied' && plan.state !== 'loosened') return no('wrong-state');
      if (plan.letGo.includes(event.by)) return no('not-pulled');
      if (!isTheDay(plan, now)) return no('not-the-day-yet');
      return yes({ ...plan, state: 'undone' });

    case 'keep':
      if (plan.state !== 'undone') return no('wrong-state');
      if (now < plan.startsAt) return no('not-started-yet');
      return yes({ ...plan, state: 'kept', endedAt: now });

    case 'did-not-happen':
      if (plan.state !== 'undone') return no('wrong-state');
      if (now < plan.startsAt) return no('not-started-yet');
      return yes(end(plan, 'did-not-happen', now));

    case 'item-add': {
      const text = event.text.trim();
      if (plan.state !== 'undone') return no('wrong-state');
      if (!text) return no('empty-item');
      return yes({ ...plan, checklist: [...plan.checklist, { id: event.id, text, done: false }] });
    }

    case 'item-toggle':
    case 'item-remove': {
      if (plan.state !== 'undone') return no('wrong-state');
      if (!plan.checklist.some((i) => i.id === event.id)) return no('no-such-item');
      const checklist: ChecklistItem[] =
        event.type === 'item-remove'
          ? plan.checklist.filter((i) => i.id !== event.id)
          : plan.checklist.map((i) => (i.id === event.id ? { ...i, done: !i.done } : i));
      return yes({ ...plan, checklist });
    }
  }
}

/**
 * Sample plans can have their dates moved so the whole loop fits in a minute.
 * Refused for real plans.
 */
export function moveSample(plan: Plan, to: 'deadline' | 'day' | 'after', now: number): Plan {
  if (!plan.sample) return plan;
  if (to === 'deadline') {
    if (plan.state !== 'pulling' && plan.state !== 'wrapped') return plan;
    return settle({ ...plan, deadline: now }, now);
  }
  // "The day" must not cross midnight in the plan's own zone.
  let startsAt = now + HOUR;
  while (to === 'day' && dayNumber(startsAt, plan.tz) !== dayNumber(now, plan.tz)) startsAt -= 5 * MINUTE;
  if (to === 'after') startsAt = now - MINUTE;
  // A time someone would actually say.
  const round = Math.floor(startsAt / (5 * MINUTE)) * 5 * MINUTE;
  if (to === 'after' || round > now) startsAt = round;
  return { ...plan, startsAt, deadline: Math.min(plan.deadline, now - MINUTE) };
}

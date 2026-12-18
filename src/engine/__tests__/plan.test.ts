import { describe, expect, it } from 'vitest';
import { apply, createPlan, isTheDay, moveSample, problemsWith, settle, type NewPlan, type PlanEvent } from '../plan';
import { DAY, HOUR, MINUTE, toEpoch } from '../time';
import type { Plan } from '../types';

const tz = 'Asia/Kolkata';
const now = toEpoch({ year: 2026, month: 12, day: 18, hour: 12, minute: 0 }, tz);
const people = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase() }));
const base: NewPlan = {
  id: 'p1',
  title: 'Momos',
  place: 'Dolma Aunty',
  startsAt: now + 2 * DAY,
  tz,
  deadline: now + DAY,
  people,
  wrapperId: 'a',
};

function run(plan: Plan, events: PlanEvent[], at = now): Plan {
  return events.reduce((p, e) => {
    const r = apply(p, e, at);
    if (!r.ok) throw new Error(`${e.type} refused: ${r.why}`);
    return r.plan;
  }, plan);
}
const why = (p: Plan, e: PlanEvent, at = now) => {
  const r = apply(p, e, at);
  return r.ok ? null : r.why;
};
const pull = (by: string): PlanEvent => ({ type: 'pull', by });
const letGo = (by: string): PlanEvent => ({ type: 'let-go', by });
const open = () => run(createPlan(base, now), [{ type: 'hand-out' }]);
const tied = () => run(open(), [pull('a'), pull('b'), pull('c')]);

describe('wrapping', () => {
  it('refuses plans that cannot work', () => {
    expect(problemsWith(base, now)).toEqual([]);
    expect(problemsWith({ ...base, title: '  ' }, now)).toHaveLength(1);
    expect(problemsWith({ ...base, people: [people[0]] }, now)).toHaveLength(1);
    expect(problemsWith({ ...base, deadline: base.startsAt + 1 }, now)).toHaveLength(1);
    expect(problemsWith({ ...base, people: [people[0], people[0]] }, now)).toHaveLength(1);
    expect(() => createPlan({ ...base, wrapperId: 'z' }, now)).toThrow();
  });
  it('nobody can pull until the ends are handed out', () => {
    expect(why(createPlan(base, now), pull('a'))).toBe('wrong-state');
  });
});

describe('pulling', () => {
  it('ties only when the last end is pulled', () => {
    const two = run(open(), [pull('a'), pull('b')]);
    expect(two.state).toBe('pulling');
    expect(run(two, [pull('c')]).state).toBe('tied');
  });
  it('keeps no record of the order once tied', () => {
    expect(tied().pulled).toEqual([]);
    expect(tied().hourly).toBeNull();
  });
  it('lets someone change their mind quietly', () => {
    const p = run(open(), [pull('a'), letGo('a'), pull('b'), pull('c')]);
    expect(p.state).toBe('pulling');
    expect(p.letGo).toEqual([]);
  });
  it('refuses strangers and double pulls', () => {
    expect(why(open(), pull('z'))).toBe('not-in-plan');
    expect(why(run(open(), [pull('a')]), pull('a'))).toBe('already-pulled');
  });
});

describe('deadline', () => {
  it('takes a pull a millisecond before and refuses one on the dot', () => {
    const p = run(open(), [pull('a'), pull('b')]);
    const just = apply(p, pull('c'), base.deadline - 1);
    expect(just.plan.state).toBe('tied');
    const late = apply(p, pull('c'), base.deadline);
    expect(late.ok).toBe(false);
    expect(late.plan.state).toBe('expired');
  });
  it('deletes the pulls when it does not tie', () => {
    const p = settle(run(open(), [pull('a'), pull('b')]), base.deadline + 5 * DAY);
    expect(p).toMatchObject({ state: 'expired', endReason: 'deadline', endedAt: base.deadline, pulled: [], hourly: null });
    expect(JSON.stringify(p)).not.toContain('"pulled":["');
  });
  it('also ends plans that were never handed out', () => {
    expect(settle(createPlan(base, now), base.deadline).state).toBe('expired');
  });
  it('never touches a plan that tied', () => {
    const t = tied();
    expect(settle(t, base.deadline + 30 * DAY)).toBe(t);
  });
});

describe('after it ties', () => {
  it('letting go is public and can be taken back', () => {
    const p = run(tied(), [letGo('b')]);
    expect(p).toMatchObject({ state: 'loosened', letGo: ['b'] });
    expect(run(p, [pull('b')])).toMatchObject({ state: 'tied', letGo: [] });
  });
  it('one holder is not a plan', () => {
    const p = run(tied(), [letGo('b'), letGo('c')]);
    expect(p).toMatchObject({ state: 'expired', endReason: 'let-go', letGo: ['b', 'c'] });
  });
  it('cannot let go once it has started', () => {
    expect(why(tied(), letGo('b'), base.startsAt)).toBe('already-started');
  });
  it('unties from midnight in the plan zone, not the phone zone', () => {
    const t = tied();
    const midnight = toEpoch({ year: 2026, month: 12, day: 20, hour: 0, minute: 0 }, tz);
    expect(isTheDay(t, midnight - 1)).toBe(false);
    expect(why(t, { type: 'untie', by: 'a' }, midnight - 1)).toBe('not-the-day-yet');
    expect(run(t, [{ type: 'untie', by: 'a' }], midnight).state).toBe('undone');
  });
  it('someone who let go cannot open the parcel', () => {
    const p = run(tied(), [letGo('b')]);
    expect(why(p, { type: 'untie', by: 'b' }, base.startsAt)).toBe('not-pulled');
  });
});

describe('the day', () => {
  const undone = () => run(tied(), [{ type: 'untie', by: 'a' }], base.startsAt - HOUR);
  it('keeps the bow only after the plan has started', () => {
    expect(why(undone(), { type: 'keep' }, base.startsAt - 1)).toBe('not-started-yet');
    expect(run(undone(), [{ type: 'keep' }], base.startsAt)).toMatchObject({ state: 'kept', endedAt: base.startsAt });
  });
  it('a plan that did not happen does not reach the shelf', () => {
    expect(run(undone(), [{ type: 'did-not-happen' }], base.startsAt).endReason).toBe('did-not-happen');
  });
  it('runs the shared checklist', () => {
    let p = run(undone(), [
      { type: 'item-add', id: '1', text: ' Cards ' },
      { type: 'item-add', id: '2', text: 'Chutney' },
      { type: 'item-toggle', id: '1' },
    ]);
    expect(p.checklist).toEqual([
      { id: '1', text: 'Cards', done: true },
      { id: '2', text: 'Chutney', done: false },
    ]);
    p = run(p, [{ type: 'item-remove', id: '1' }]);
    expect(p.checklist).toHaveLength(1);
    expect(why(p, { type: 'item-add', id: '3', text: ' ' })).toBe('empty-item');
    expect(why(p, { type: 'item-toggle', id: '9' })).toBe('no-such-item');
  });
});

describe('no event is ever accepted in a state it does not belong to', () => {
  const all: PlanEvent[] = [
    { type: 'hand-out' },
    pull('a'),
    letGo('a'),
    { type: 'untie', by: 'a' },
    { type: 'keep' },
    { type: 'did-not-happen' },
    { type: 'item-add', id: 'x', text: 'x' },
  ];
  const late = base.startsAt + HOUR;
  const kept = run(run(tied(), [{ type: 'untie', by: 'a' }], late), [{ type: 'keep' }], late);
  const expired = settle(open(), base.deadline);
  it.each([
    ['kept', kept],
    ['expired', expired],
  ])('%s is final', (_, p) => {
    for (const e of all) expect(apply(p, e, late)).toMatchObject({ ok: false, plan: p });
  });
});

describe('sample time travel', () => {
  it('does nothing to a real plan', () => {
    const p = tied();
    expect(moveSample(p, 'day', now)).toBe(p);
  });
  it('moves a sample to today without crossing midnight', () => {
    const p = { ...tied(), sample: true };
    const lateNight = toEpoch({ year: 2026, month: 12, day: 18, hour: 23, minute: 40 }, tz);
    const moved = moveSample(p, 'day', lateNight);
    expect(isTheDay(moved, lateNight)).toBe(true);
    expect(moved.startsAt).toBeGreaterThan(lateNight);
    const after = moveSample(p, 'after', now).startsAt;
    expect(after).toBeLessThan(now);
    expect(after).toBeGreaterThan(now - 10 * MINUTE);
    expect(moved.paperHour).toBe(p.paperHour);
  });
});

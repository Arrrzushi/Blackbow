import { describe, expect, it } from 'vitest';
import { apply, createPlan, settle } from '../plan';
import { viewFor } from '../privacy';
import { DAY, HOUR } from '../time';
import type { Plan } from '../types';
import { coalitions, leaks, worlds, type World } from './worlds';

const now = Date.UTC(2026, 11, 18, 10, 20);
const ids = ['a', 'b', 'c', 'd', 'e', 'f'];

function open(n: number): Plan {
  const people = ids.slice(0, n).map((id) => ({ id, name: id }));
  const p = createPlan(
    { id: 'p', title: 't', place: '', startsAt: now + 3 * DAY, tz: 'UTC', deadline: now + 2 * DAY, people, wrapperId: 'a' },
    now,
  );
  return apply(p, { type: 'hand-out' }, now).plan;
}

/** Every combination of pulls that has not tied. */
const plans = (n: number): World<Plan>[] =>
  worlds(n, (pulls) => pulls.reduce((p, i) => apply(p, { type: 'pull', by: ids[i] }, now + i).plan, open(n)));

const later = now + HOUR;

describe('nobody can work out another person before it ties', () => {
  it.each([2, 3, 4, 5, 6])('group of %i: every combination of pulls, every set of friends comparing screens', (n) => {
    expect(leaks(n, plans(n), (p, v) => viewFor(p, ids[v], later))).toEqual([]);
  });

  it('checks every set of friends, up to all but one', () => {
    expect(coalitions(4)).toHaveLength(4 + 6 + 4);
  });

  it('the test itself catches the obvious designs', () => {
    const own = (p: Plan, v: number) => p.pulled.includes(ids[v]);
    const others = (p: Plan, v: number) => p.pulled.filter((x) => x !== ids[v]).length;
    expect(leaks(5, plans(5), (p, v) => [own(p, v), others(p, v)])).not.toEqual([]);
    // "Show the total once it reaches two" looks safe and is not.
    expect(leaks(5, plans(5), (p, v) => [own(p, v), p.pulled.length >= 2 ? p.pulled.length : null])).not.toEqual([]);
  });

  it('a count with both ends blurred is safe for one viewer and not for two', () => {
    const blurred = (p: Plan, v: number) => {
      const k = p.pulled.filter((x) => x !== ids[v]).length;
      return [p.pulled.includes(ids[v]), k < 2 ? 'hidden' : `at least ${Math.min(k, 3)}`];
    };
    const found = leaks(5, plans(5), blurred);
    expect(found.filter((l) => l.who.length === 1)).toEqual([]);
    expect(found.filter((l) => l.who.length === 2).length).toBeGreaterThan(0);
  });
});

describe('after it fails to tie', () => {
  it.each([2, 3, 4, 5, 6])('group of %i: every failed plan looks identical to everyone', (n) => {
    const screens = new Set<string>();
    const stored = new Set<string>();
    for (const w of plans(n)) {
      const dead = settle(w.value, now + 2 * DAY);
      stored.add(JSON.stringify(dead));
      for (const v of ids.slice(0, n)) screens.add(JSON.stringify(viewFor(dead, v, now + 2 * DAY)));
    }
    expect(screens.size).toBe(1);
    expect(stored.size).toBe(1);
  });
});

describe('what becomes public', () => {
  const tie = (n: number) => ids.slice(0, n).reduce((p, by) => apply(p, { type: 'pull', by }, now).plan, open(n));
  it('letting go after the tie names the person', () => {
    const p = apply(tie(3), { type: 'let-go', by: 'c' }, now).plan;
    const seen = viewFor(p, 'a', now);
    expect(seen.letGo).toEqual(['c']);
    expect(seen.holding).toEqual(['a', 'b']);
    expect(seen.you).toMatchObject({ canLetGo: true, letGoShows: true, canPull: false });
    expect(viewFor(p, 'c', now).you).toMatchObject({ canPull: true, canLetGo: false });
  });
  it('a stranger can do nothing', () => {
    expect(viewFor(tie(3), 'zz', now).you).toMatchObject({ isIn: false, canPull: false, canLetGo: false, canUntie: false });
  });
});

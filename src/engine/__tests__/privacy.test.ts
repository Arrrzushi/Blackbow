import { describe, expect, it } from 'vitest';
import { apply, createPlan, settle } from '../plan';
import { viewFor } from '../privacy';
import { DAY, HOUR } from '../time';
import type { Plan } from '../types';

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

/** Every combination of pulls that has not tied, with the hourly count caught up. */
function worlds(n: number): { bits: number; plan: Plan }[] {
  const out = [];
  for (let bits = 0; bits < (1 << n) - 1; bits++) {
    let plan = open(n);
    for (let i = 0; i < n; i++) {
      if (bits & (1 << i)) plan = apply(plan, { type: 'pull', by: ids[i] }, now + i).plan;
    }
    out.push({ bits, plan: settle(plan, now + HOUR) });
  }
  return out;
}

/**
 * For each viewer, put worlds that look the same in one bucket. In every bucket,
 * every other person must appear both with and without a pull.
 */
function leaks(n: number, show: (plan: Plan, viewer: string) => unknown): string[] {
  const found: string[] = [];
  for (let v = 0; v < n; v++) {
    const buckets = new Map<string, number[]>();
    for (const w of worlds(n)) {
      const screen = JSON.stringify(show(w.plan, ids[v]));
      buckets.set(screen, [...(buckets.get(screen) ?? []), w.bits]);
    }
    for (const [screen, bits] of buckets) {
      for (let o = 0; o < n; o++) {
        if (o === v) continue;
        const yes = bits.filter((b) => b & (1 << o)).length;
        if (yes === 0 || yes === bits.length) found.push(`${ids[v]} learns ${ids[o]} from ${screen}`);
      }
    }
  }
  return found;
}

const later = now + HOUR + 1;

describe('nobody can work out another person before it ties', () => {
  it.each([3, 4, 5, 6])('group of %i, every combination of pulls, every viewer', (n) => {
    expect(leaks(n, (p, v) => viewFor(p, v, later))).toEqual([]);
  });

  it('group of 2: the only thing learned is what not tying already says', () => {
    const found = leaks(2, (p, v) => viewFor(p, v, later));
    expect(found).toHaveLength(2);
    for (const line of found) expect(line).toContain('"pulled":true');
  });

  it('the test itself catches the obvious designs', () => {
    const others = (p: Plan, v: string) => p.pulled.filter((x) => x !== v).length;
    const own = (p: Plan, v: string) => p.pulled.includes(v);
    expect(leaks(5, (p, v) => [own(p, v), others(p, v)])).not.toEqual([]);
    // "Show the total once it reaches two" looks safe and is not.
    expect(leaks(5, (p, v) => [own(p, v), p.pulled.length >= 2 ? p.pulled.length : null])).not.toEqual([]);
  });
});

describe('after it fails to tie', () => {
  it.each([2, 3, 4, 5, 6])('group of %i: every failed plan looks identical to everyone', (n) => {
    const screens = new Set<string>();
    const stored = new Set<string>();
    for (const w of worlds(n)) {
      const dead = settle(w.plan, now + 2 * DAY);
      stored.add(JSON.stringify(dead));
      for (const v of ids.slice(0, n)) screens.add(JSON.stringify(viewFor(dead, v, now + 2 * DAY)));
    }
    expect(screens.size).toBe(1);
    expect(stored.size).toBe(1);
  });
});

describe('timing', () => {
  it('the count moves on the hour, not when someone pulls', () => {
    let p = open(6);
    for (const by of ['b', 'c', 'd']) p = apply(p, { type: 'pull', by }, now + 1000).plan;
    expect(viewFor(p, 'a', now + 2000).progress).toEqual({ kind: 'hidden', why: 'too-few' });
    const hour = Date.UTC(2026, 11, 18, 11);
    expect(viewFor(p, 'a', hour).progress).toEqual({ kind: 'at-least', others: 3, asOf: hour });
    // Someone lets go quietly. The screen does not react either.
    p = apply(p, { type: 'let-go', by: 'd' }, hour + 1000).plan;
    expect(viewFor(p, 'a', hour + 2000).progress).toMatchObject({ others: 3 });
    expect(viewFor(p, 'a', hour + HOUR).progress).toMatchObject({ others: 2 });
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

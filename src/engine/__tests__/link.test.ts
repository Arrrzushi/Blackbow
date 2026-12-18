import { describe, expect, it } from 'vitest';
import { decodeInvite, encodeInvite } from '../link';
import { apply, createPlan } from '../plan';
import { hash } from '../random';

const now = Date.UTC(2026, 11, 18, 10);
const people = [
  { id: 'me', name: 'Anaïs' },
  { id: 'm', name: 'मीरा' },
  { id: 'k', name: 'O’Brien' },
];
const plan = createPlan(
  { id: 'p9', title: 'Chai, then the late show', place: 'Café Lota', startsAt: now + 9e7, tz: 'Asia/Kolkata', deadline: now + 8e7, people, wrapperId: 'm', paperTurn: 2 },
  now,
);

describe('invite link', () => {
  it('survives the trip, accents and all', () => {
    const r = decodeInvite(encodeInvite(plan));
    expect(r).toEqual({
      ok: true,
      invite: {
        id: 'p9', title: plan.title, place: plan.place, startsAt: plan.startsAt, tz: plan.tz,
        deadline: plan.deadline, people, wrapperId: 'm', paperTurn: 2,
      },
    });
    expect(encodeInvite(plan)).toMatch(/^[\w.-]+$/);
  });
  it('is the same link no matter who has pulled', () => {
    let p = apply(plan, { type: 'hand-out' }, now).plan;
    const before = encodeInvite(p);
    p = apply(p, { type: 'pull', by: 'k' }, now).plan;
    expect(encodeInvite(p)).toBe(before);
  });
  it('rejects damage', () => {
    const good = encodeInvite(plan);
    for (const bad of ['', '.', 'abc', good.slice(0, -1), `x${good}`, good.replace('.', ''), `${good}zz`]) {
      expect(decodeInvite(bad)).toEqual({ ok: false, why: 'damaged' });
    }
  });
  it('rejects well formed nonsense', () => {
    const pack = (v: unknown) => {
      const s = Buffer.from(JSON.stringify(v)).toString('base64url');
      return `${s}.${hash(s).toString(36)}`;
    };
    const ok = [1, 'p', 'Tea', '', 200, 'UTC', 100, [['a', 'A'], ['b', 'B']], 0, 0];
    expect(decodeInvite(pack(ok)).ok).toBe(true);
    const swap = (i: number, v: unknown) => pack(ok.map((x, j) => (j === i ? v : x)));
    for (const bad of [swap(2, ' '), swap(2, 'x'.repeat(81)), swap(5, 'Mars/Base'), swap(6, 300), swap(7, [['a', 'A']]), swap(7, [['a', 'A'], ['a', 'B']]), swap(8, 5), swap(9, -1), pack({}), pack(null)]) {
      expect(decodeInvite(bad)).toEqual({ ok: false, why: 'damaged' });
    }
    expect(decodeInvite(swap(0, 2))).toEqual({ ok: false, why: 'newer-version' });
  });
});

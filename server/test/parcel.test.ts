import { describe, expect, it } from 'vitest';
import { leaks, range, worlds } from '../../src/engine/__tests__/worlds';
import { DAY, HOUR, MINUTE } from '../../src/engine/time';
import { makeCode, readCode, type Answer, type Ask } from '../../src/engine/wire';
import { KEEP_EXPIRED, KEEP_TIED, Parcel, TIE_DELAY, type Reply, type Shelf } from '../src/parcel';

const start = Date.UTC(2026, 11, 18, 10, 20);
const NAMES = ['Asha', 'Bela', 'Chand', 'Dev', 'Esha', 'Farid'];
const CODE = 'BCDF2345';

/** A server with a clock we hold, and a shelf that writes down every touch. */
function server() {
  let now = start;
  let record: string | undefined;
  let wake: number | null = null;
  let trace: string[] = [];
  const shelf: Shelf = {
    get: async () => (trace.push(`get ${record?.length ?? 0}`), record),
    put: async (r) => {
      trace.push(`put ${r.length}`);
      record = r;
    },
    wakeAt: async (t) => {
      trace.push(`wake ${t}`);
      wake = t;
    },
    clear: async () => {
      record = undefined;
      wake = null;
    },
  };
  return {
    parcel: new Parcel(shelf, () => now),
    to: (t: number) => void (now = t),
    /** Runs alarms that are due, the way Cloudflare does. */
    async until(t: number) {
      const told: boolean[] = [];
      while (wake !== null && wake <= t) {
        now = Math.max(now, wake);
        wake = null;
        told.push((await this.parcel.wake()).tell);
      }
      now = t;
      return told;
    },
    record: () => record,
    touches() {
      const t = trace;
      trace = [];
      return t;
    },
  };
}

const value = <T>(r: Reply<T> | null): T => {
  if (!r?.ok) throw new Error(r?.why ?? 'taken');
  return r.value;
};

async function group(n: number) {
  const s = server();
  const first = value(
    await s.parcel.wrap(CODE, { title: 'Momos', place: 'Gate 2', startsAt: start + 3 * DAY, tz: 'Asia/Kolkata', deadline: start + 2 * DAY, names: NAMES.slice(0, n), paperTurn: 0 }),
  );
  const tokens = [first.token];
  for (let i = 1; i < n; i++) tokens.push(value(await s.parcel.join({ seat: `p${i}` })).token);
  return { ...s, tokens, act: (i: number, ask: Ask) => s.parcel.act(tokens[i], ask) };
}
type Group = Awaited<ReturnType<typeof group>>;

/** Everything one phone can get out of the server, probing as hard as it likes without changing the outcome. */
async function everything(g: Group, i: number): Promise<unknown> {
  g.touches();
  const { parcel, tokens } = g;
  const out: unknown[] = [await parcel.mine(tokens[i]), await parcel.look()];
  // Claiming to be each person in turn, as anyone with the link can.
  for (const seat of range(tokens.length)) {
    const r = value(await parcel.join({ seat: `p${seat}` }));
    out.push(r.answer, await parcel.mine(r.token), await parcel.act(r.token, { type: 'let-go', quiet: true }));
  }
  out.push(await parcel.act(tokens[i], { type: 'let-go', quiet: false }));
  for (const bad of [{}, null, { type: 'item-add', id: 'x', text: 'Cards' }, { type: 'item-toggle', id: 'x' }, { type: 'nonsense' }]) out.push(await parcel.act(tokens[i], bad));
  for (const forged of ['', 'p1', `${tokens[i]}x`, tokens[i].replace(/^p\d/, `p${(i + 1) % tokens.length}`)]) out.push(await parcel.mine(forged), await parcel.act(forged, { type: 'pull' }));
  out.push(await parcel.join({ seat: 'p9' }), await parcel.join(null));
  // What was read and written, in order, with lengths. Time spent follows from this.
  out.push(g.touches());
  return out;
}

async function everyWorld(n: number) {
  const list = worlds(n, (pulls) => pulls);
  const out = [];
  for (const w of list) {
    const g = await group(n);
    for (const i of w.value) await g.act(i, { type: 'pull' });
    const seen: unknown[] = [];
    for (const v of range(n)) seen.push(await everything(g, v));
    out.push({ bits: w.bits, value: seen });
  }
  return out;
}

describe('the server’s answers give nobody away', () => {
  it.each([2, 3, 4, 5, 6])('group of %i: every world, every set of friends, every request, every error, every read and write', async (n) => {
    expect(leaks(n, await everyWorld(n), (seen, v) => seen[v])).toEqual([]);
  });

  it('says the same thing and does the same work for a first pull and a second to last one', async () => {
    const shapes = new Set<string>();
    for (const before of [[], [1], [1, 2], [2, 3]]) {
      const g = await group(5);
      for (const i of before) await g.act(i, { type: 'pull' });
      g.touches();
      const reply = await g.act(0, { type: 'pull' });
      shapes.add(JSON.stringify([reply, g.touches()]));
    }
    expect(shapes.size).toBe(1);
  });

  it('pushes nothing to the other phones until it ties', async () => {
    const g = await group(4);
    for (const i of [1, 2, 3]) {
      expect(await g.act(i, { type: 'pull' })).toMatchObject({ ok: true, tell: false });
      expect(await g.act(i, { type: 'let-go', quiet: true })).toMatchObject({ ok: true, tell: false });
      expect(await g.act(i, { type: 'pull' })).toMatchObject({ ok: true, tell: false });
    }
    expect(await g.act(0, { type: 'pull' })).toMatchObject({ ok: true, tell: true, value: { state: 'tied' } });
  });

  it('the proof notices a server that answers honestly about the others', async () => {
    const all = await everyWorld(3);
    const chatty = all.map((w) => ({ bits: w.bits, value: w.value.map((seen) => [seen, w.bits.toString(2).split('1').length - 1]) }));
    expect(leaks(3, chatty, (seen, v) => seen[v])).not.toEqual([]);
  });

  it('a second phone with the same name is not told about the first', async () => {
    const g = await group(3);
    const before = value(await g.parcel.join({ seat: 'p1' })).answer;
    await g.act(1, { type: 'pull' });
    expect(value(await g.parcel.join({ seat: 'p1' })).answer).toEqual(before);
  });
});

describe('the deadline', () => {
  it('wakes by itself, tells everyone at once, and deletes the pulls', async () => {
    const records = new Set<string>();
    for (const pulls of [[], [0], [0, 1], [1, 2]]) {
      const g = await group(3);
      for (const i of pulls) await g.act(i, { type: 'pull' });
      expect(await g.until(start + 2 * DAY)).toEqual([true]);
      const r = JSON.parse(g.record()!) as { plan: { pulled: string[] }; holds: object; key: string };
      expect(r.plan.pulled).toEqual([]);
      expect(r.holds).toEqual({});
      records.add(JSON.stringify({ ...r, key: '' }));
      expect(value(await g.parcel.mine(g.tokens[1]))).toMatchObject({ state: 'expired', endReason: 'deadline', pulled: null });
      // Too late to pull, and the answer does not change its tone.
      expect(value(await g.act(1, { type: 'pull' }))).toMatchObject({ state: 'expired' });
    }
    // However close it came, the same thing is left behind.
    expect(records.size).toBe(1);
  });

  it('forgets the whole plan later', async () => {
    const dead = await group(2);
    await dead.until(start + 2 * DAY + KEEP_EXPIRED + HOUR);
    expect(dead.record()).toBeUndefined();
    const tied = await group(2);
    for (const i of [0, 1]) await tied.act(i, { type: 'pull' });
    await tied.until(start + 3 * DAY + KEEP_TIED - HOUR);
    expect(tied.record()).toBeDefined();
    await tied.until(start + 3 * DAY + KEEP_TIED + HOUR);
    expect(tied.record()).toBeUndefined();
    expect(await tied.parcel.mine(tied.tokens[0])).toEqual({ ok: false, why: 'not-found' });
  });
});

describe('tying', () => {
  it('gives every phone the same instant, a moment from now', async () => {
    const g = await group(3);
    for (const i of [0, 1, 2]) await g.act(i, { type: 'pull' });
    const times = await Promise.all(g.tokens.map(async (t) => value(await g.parcel.mine(t)).tiesAt));
    expect(new Set(times)).toEqual(new Set([start + TIE_DELAY]));
    expect(g.record()).not.toContain('"pulled":["');
  });

  it('a quiet let go that arrives after the tie does nothing', async () => {
    const g = await group(2);
    for (const i of [0, 1]) await g.act(i, { type: 'pull' });
    expect(value(await g.act(0, { type: 'let-go', quiet: true }))).toMatchObject({ state: 'tied', letGo: [] });
    expect(await g.act(0, { type: 'let-go', quiet: false })).toMatchObject({ tell: true, value: { state: 'expired', endReason: 'let-go', letGo: ['p0'] } });
  });

  it('two last pulls in the same breath tie it', async () => {
    const g = await group(4);
    await Promise.all([0, 1, 2, 3].map((i) => g.act(i, { type: 'pull' })));
    expect(value(await g.parcel.mine(g.tokens[0])).state).toBe('tied');
  });

  it('counts a person once, however many phones they use', async () => {
    const g = await group(3);
    await g.act(0, { type: 'pull' });
    for (let i = 0; i < 3; i++) await g.parcel.act(value(await g.parcel.join({ seat: 'p0' })).token, { type: 'pull' });
    expect(value(await g.parcel.mine(g.tokens[0])).state).toBe('pulling');
  });

  it('shares the list on the day, only with people still holding on', async () => {
    const g = await group(3);
    for (const i of [0, 1, 2]) await g.act(i, { type: 'pull' });
    const add: Ask = { type: 'item-add', id: 'i1', text: 'Cards' };
    expect(value(await g.act(1, add)).checklist).toEqual([]);
    await g.act(2, { type: 'let-go', quiet: false });
    g.to(start + 3 * DAY - 30 * MINUTE);
    expect(value(await g.act(2, add)).checklist).toEqual([]);
    expect(await g.act(1, add)).toMatchObject({ tell: true, value: { checklist: [{ text: 'Cards', done: false }] } });
    const seen: Answer = value(await g.parcel.mine(g.tokens[0]));
    expect(seen).toMatchObject({ state: 'loosened', letGo: ['p2'], checklist: [{ id: 'i1' }] });
  });
});

describe('what comes in from outside', () => {
  const good = { title: 'Momos', place: '', startsAt: start + 3 * DAY, tz: 'UTC', deadline: start + DAY, names: ['A', 'B'], paperTurn: 0 };
  it.each([
    ['no title', { title: ' ' }],
    ['a novel for a title', { title: 'x'.repeat(81) }],
    ['one name', { names: ['A'] }],
    ['seven names', { names: 'ABCDEFG'.split('') }],
    ['an empty name', { names: ['A', ' '] }],
    ['a past deadline', { deadline: start - 1 }],
    ['a deadline after the start', { deadline: start + 4 * DAY }],
    ['an unknown zone', { tz: 'Moon/Base' }],
    ['a plan years away', { startsAt: start + 500 * DAY }],
    ['text for a time', { startsAt: 'soon' }],
  ])('refuses %s', async (_, change) => {
    expect(await server().parcel.wrap(CODE, { ...good, ...change })).toEqual({ ok: false, why: 'bad-request' });
  });
  it('never gives one code to two plans', async () => {
    const { parcel } = server();
    value(await parcel.wrap(CODE, good));
    expect(await parcel.wrap(CODE, { ...good, title: 'Something else' })).toBeNull();
    expect(value(await parcel.look()).title).toBe('Momos');
  });
  it('keeps the list to a sane length', async () => {
    const g = await group(2);
    for (const i of [0, 1]) await g.act(i, { type: 'pull' });
    g.to(start + 3 * DAY - MINUTE);
    for (let i = 0; i < 60; i++) await g.act(0, { type: 'item-add', id: `i${i}`, text: 'x' });
    expect(value(await g.parcel.mine(g.tokens[0])).checklist).toHaveLength(40);
  });
});

describe('codes', () => {
  it('read back however they were typed', () => {
    const code = makeCode((b) => crypto.getRandomValues(b));
    expect(code).toHaveLength(8);
    expect(readCode(` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `)).toBe(code);
    for (const bad of ['', 'ABCDEFGH', code.slice(1), `${code}2`, '../../me']) expect(readCode(bad)).toBeNull();
  });
  it('use every letter about equally', () => {
    const seen = new Map<string, number>();
    for (let i = 0; i < 4000; i++) for (const c of makeCode((b) => crypto.getRandomValues(b))) seen.set(c, (seen.get(c) ?? 0) + 1);
    expect(seen.size).toBe(27);
    for (const n of seen.values()) expect(Math.abs(n / ((4000 * 8) / 27) - 1)).toBeLessThan(0.2);
  });
});

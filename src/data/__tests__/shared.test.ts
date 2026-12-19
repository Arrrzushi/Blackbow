import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Parcel, TIE_DELAY, type Reply, type Shelf } from '../../../server/src/parcel';
import { DAY, HOUR } from '../../engine/time';
import { makeCode } from '../../engine/wire';
import { EMPTY_BOOK, type Repository } from '../repository';
import type { Got, Remote } from '../server';
import { createStore, type Store } from '../store';

const start = Date.UTC(2026, 11, 18, 10, 20);

/** The real server logic behind a cable that can be pulled out. */
function cloud() {
  const shelves = new Map<string, string>();
  const phones: ((code: string) => void)[] = [];
  let up = true;
  const parcels = new Map<string, Parcel>();
  const parcel = (code: string) => {
    const known = parcels.get(code);
    if (known) return known;
    const shelf: Shelf = {
      get: async () => shelves.get(code),
      put: async (r) => void shelves.set(code, r),
      wakeAt: async () => undefined,
      clear: async () => void shelves.delete(code),
    };
    const made = new Parcel(shelf);
    parcels.set(code, made);
    return made;
  };
  const through = async <T>(work: () => Promise<Reply<T> | null>, code?: string): Promise<Got<T>> => {
    if (!up) return { ok: false, why: 'offline' };
    const r = await work();
    if (!r) throw new Error('that code is taken');
    if (r.ok && r.tell && code) phones.forEach((p) => p(code));
    return r;
  };
  const remote: Remote = {
    wrap: (body) => {
      const code = makeCode((b) => crypto.getRandomValues(b));
      return through(() => parcel(code).wrap(code, body));
    },
    look: (code) => through(() => parcel(code).look()),
    join: (code, seat) => through(() => parcel(code).join({ seat })),
    mine: (code, token) => through(() => parcel(code).mine(token)),
    act: (code, token, ask) => through(() => parcel(code).act(token, ask), code),
  };
  return {
    remote,
    cable: (on: boolean) => void (up = on),
    forget: () => shelves.clear(),
    /** What the live line does: every phone with the plan is told at once. */
    plug(s: Store) {
      phones.push((code) => {
        const plan = s.get().plans.find((p) => p.shared?.code === code);
        if (plan?.shared) void remote.mine(code, plan.shared.token).then((got) => got.ok && s.hear(plan.id, got.value));
      });
    },
  };
}

const memory = (): Repository => ({ load: async () => EMPTY_BOOK, save: async () => undefined, clear: async () => undefined });
/** Signing a token really leaves the thread, so let real turns of the loop go by. */
const settle = async () => {
  for (let i = 0; i < 60; i++) await new Promise((r) => setImmediate(r));
  await new Promise<void>((r) => void crypto.subtle.digest('SHA-256', new Uint8Array(1)).then(() => r()));
  for (let i = 0; i < 60; i++) await new Promise((r) => setImmediate(r));
};

async function phone(c: ReturnType<typeof cloud>, name: string) {
  const s = createStore(memory(), Date.now, c.remote);
  await s.start();
  s.onboard(name, false);
  c.plug(s);
  return s;
}

async function friends(names: string[]) {
  const c = cloud();
  const phones = await Promise.all(names.map((n) => phone(c, n)));
  const [host, ...rest] = phones;
  const people = names.slice(1).map((n) => host.addPerson(n)!);
  const plan = host.wrap({ title: 'Momos', place: 'Gate 2', startsAt: start + 2 * DAY, tz: 'UTC', deadline: start + DAY, friends: people });
  expect(await host.handOut(plan.id)).toBe(true);
  const code = host.get().plans[0].shared!.code;
  for (const [i, p] of rest.entries()) expect(await p.join(code, `p${i + 1}`)).toMatchObject({ ok: true });
  const mine = (s: Store) => s.get().plans[0];
  const pull = async (s: Store) => {
    s.act(mine(s).id, { type: 'pull', by: 'me' });
    await settle();
  };
  return { c, phones, host, code, mine, pull };
}

beforeEach(() => void vi.useFakeTimers({ now: start, toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] }));
afterEach(() => void vi.useRealTimers());

describe('a plan shared between phones', () => {
  it('puts you first on your own phone, whoever you are', async () => {
    const { phones, mine } = await friends(['Asha', 'Bela', 'Chand']);
    expect(phones.map((s) => mine(s).people.find((p) => p.id === 'me')?.name)).toEqual(['Asha', 'Bela', 'Chand']);
    expect(new Set(phones.map((s) => mine(s).people.length))).toEqual(new Set([3]));
    // Same title, same hour, same number of people, so everyone holds the same parcel.
    expect(new Set(phones.map((s) => `${mine(s).paperHour} ${mine(s).paperTurn}`)).size).toBe(1);
  });

  it('keeps every pull on the phone that made it, then ties on all of them in the same instant', async () => {
    const { phones, mine, pull } = await friends(['Asha', 'Bela', 'Chand']);
    const [a, b, c] = phones;
    await pull(a);
    await pull(b);
    expect(phones.map((s) => mine(s).pulled)).toEqual([['me'], ['me'], []]);
    expect(JSON.stringify(c.get())).not.toContain('"pulled":["');

    const tied: number[] = [];
    phones.forEach((s, i) => s.subscribe(() => mine(s).state === 'tied' && (tied[i] ??= Date.now())));
    await pull(c);
    expect(phones.map((s) => mine(s).state)).toEqual(['pulling', 'pulling', 'pulling']);
    await vi.advanceTimersByTimeAsync(TIE_DELAY + 50);
    expect(phones.map((s) => mine(s).state)).toEqual(['tied', 'tied', 'tied']);
    expect(new Set(tied).size).toBe(1);
  });

  it('lets go of your end again when a pull does not reach the server', async () => {
    const { c, host, mine, pull } = await friends(['Asha', 'Bela']);
    c.cable(false);
    await pull(host);
    expect(mine(host).pulled).toEqual([]);
    expect(host.get().net[mine(host).id]).toEqual({ trouble: 'offline' });
    c.cable(true);
    await pull(host);
    expect(mine(host).pulled).toEqual(['me']);
    expect(host.get().net[mine(host).id]).toEqual({});
  });

  it('does not call a plan off by itself while it cannot reach the server', async () => {
    const { c, host, mine } = await friends(['Asha', 'Bela']);
    c.cable(false);
    vi.setSystemTime(start + DAY + HOUR);
    host.settleAll();
    expect(mine(host).state).toBe('pulling');
    c.cable(true);
    await host.refresh(mine(host).id);
    expect(mine(host)).toMatchObject({ state: 'expired', endReason: 'deadline' });
  });

  it('knows that a plan the server has forgotten never tied', async () => {
    const { c, host, mine } = await friends(['Asha', 'Bela']);
    c.forget();
    vi.setSystemTime(start + 4 * DAY);
    await host.refresh(mine(host).id);
    expect(mine(host)).toMatchObject({ state: 'expired', pulled: [] });
  });

  it('opens, lists and keeps on the day, each on their own phone', async () => {
    const { phones, mine, pull } = await friends(['Asha', 'Bela']);
    const [a, b] = phones;
    await pull(a);
    await pull(b);
    await vi.advanceTimersByTimeAsync(2000);
    vi.setSystemTime(start + 2 * DAY - HOUR);
    a.act(mine(a).id, { type: 'untie', by: 'me' });
    expect([mine(a).state, mine(b).state]).toEqual(['undone', 'tied']);
    a.act(mine(a).id, { type: 'item-add', id: 'x', text: 'Cards' });
    await settle();
    expect([mine(a).checklist.length, mine(b).checklist.length]).toEqual([1, 1]);
    vi.setSystemTime(start + 2 * DAY + HOUR);
    a.act(mine(a).id, { type: 'keep' });
    await a.refresh(mine(a).id);
    expect(mine(a).state).toBe('kept');
  });

  it('two last pulls at once both end up tied', async () => {
    const { phones, mine } = await friends(['Asha', 'Bela', 'Chand']);
    for (const p of phones) p.act(mine(p).id, { type: 'pull', by: 'me' });
    await settle();
    await vi.advanceTimersByTimeAsync(2000);
    await settle();
    expect(phones.map((s) => mine(s).state)).toEqual(['tied', 'tied', 'tied']);
  });

  it('says so when someone lets go after the tie', async () => {
    const { phones, code, mine, pull } = await friends(['Asha', 'Bela', 'Chand']);
    for (const p of phones) await pull(p);
    await vi.advanceTimersByTimeAsync(2000);
    phones[1].act(mine(phones[1]).id, { type: 'let-go', by: 'me' });
    await settle();
    expect(phones.map((s) => mine(s).letGo)).toEqual([[`${code}-p1`], ['me'], [`${code}-p1`]]);
    expect(phones.every((s) => mine(s).state === 'loosened')).toBe(true);
  });

  it('never sends a token or a pull to anyone else', async () => {
    const { phones, mine, pull } = await friends(['Asha', 'Bela', 'Chand']);
    await pull(phones[0]);
    const others = JSON.stringify([phones[1].get(), phones[2].get()]);
    expect(others).not.toContain(mine(phones[0]).shared!.token);
  });
});

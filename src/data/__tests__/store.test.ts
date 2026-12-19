import { describe, expect, it, vi } from 'vitest';

import { decodeInvite, encodeInvite } from '../../engine/link';
import { DAY, HOUR } from '../../engine/time';
import { parseBook, UnreadableBook, type Book, type Repository } from '../repository';
import { createStore } from '../store';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));

function memory(initial: Book | null = null) {
  let text = initial ? JSON.stringify(initial) : null;
  const repo: Repository & { fail: boolean } = {
    fail: false,
    load: async () => (text === null ? null : parseBook(text)),
    save: async (b) => {
      if (repo.fail) throw new Error('disk full');
      text = JSON.stringify(b);
    },
    clear: async () => {
      text = null;
    },
  };
  return repo;
}

const T0 = Date.UTC(2026, 11, 18, 6, 30);

async function ready(samples = true) {
  let now = T0;
  const repo = memory();
  const store = createStore(repo, () => now);
  await store.start();
  store.onboard('  Aru   K ', samples);
  return { store, repo, at: (t: number) => (now = t) };
}

describe('store', () => {
  it('remembers across a restart', async () => {
    const { store, repo } = await ready();
    const before = store.get().plans;
    expect(store.get().me?.name).toBe('Aru K');
    await store.flush();
    const again = createStore(repo, () => T0);
    await again.start();
    expect(again.get()).toMatchObject({ status: 'ready', plans: before });
  });

  it('samples cover a plan one pull from tying, a tied one and some kept ones', async () => {
    const { store } = await ready();
    const states = store.get().plans.map((p) => p.state);
    expect(states).toEqual(['pulling', 'pulling', 'tied', 'kept', 'kept', 'kept']);
    expect(store.get().plans.every((p) => p.sample)).toBe(true);
    const out = store.act('sample-momos', { type: 'pull', by: 'me' });
    expect(out?.plan.state).toBe('tied');
  });

  it('samples are valid at any hour of any day', async () => {
    for (let h = 0; h < 24 * 8; h += 5) {
      const store = createStore(memory(), () => T0 + h * HOUR);
      await store.start();
      expect(() => store.onboard('A', true)).not.toThrow();
    }
  });

  it('lets deadlines fall while the app was closed', async () => {
    const { store, at } = await ready();
    at(T0 + 3 * DAY);
    store.settleAll();
    const momos = store.get().plans.find((p) => p.id === 'sample-momos');
    expect(momos).toMatchObject({ state: 'expired', pulled: [] });
  });

  it('says so when a save fails, and recovers', async () => {
    const { store, repo } = await ready(false);
    repo.fail = true;
    store.addPerson('Tara');
    await store.flush();
    expect(store.get().unsaved).toBe(true);
    repo.fail = false;
    store.addPerson('Ishaan');
    await store.flush();
    expect(store.get().unsaved).toBe(false);
  });

  it('a damaged book is reported, not silently replaced', async () => {
    expect(() => parseBook('{')).toThrow(UnreadableBook);
    const repo = memory();
    repo.load = async () => parseBook('[]');
    const store = createStore(repo);
    await store.start();
    expect(store.get().status).toBe('unreadable');
    await store.wipe();
    expect(store.get()).toMatchObject({ status: 'ready', me: null });
  });

  it('a real plan with real friends is not a sample', async () => {
    const { store } = await ready(false);
    const tara = store.addPerson('Tara')!;
    expect(store.addPerson('   ')).toBeNull();
    const plan = store.wrap({ title: 'Swim', place: '', startsAt: T0 + DAY, tz: 'UTC', deadline: T0 + HOUR, friends: [tara] });
    expect(plan.sample).toBeUndefined();
    expect(plan.people.map((p) => p.id)).toEqual(['me', tara.id]);
    store.rename(tara.id, 'Tara S');
    expect(store.get().plans[0].people[1].name).toBe('Tara S');
  });

  it('an invite lands on another phone under the name you pick', async () => {
    const a = await ready(false);
    const tara = a.store.addPerson('Tara')!;
    const plan = a.store.wrap({ title: 'Swim', place: 'Talkatora', startsAt: T0 + DAY, tz: 'UTC', deadline: T0 + HOUR, friends: [tara] });
    const link = decodeInvite(encodeInvite(plan));
    if (!link.ok) throw new Error('link');

    const b = await ready(false);
    b.store.rename('me', 'Tara');
    expect(b.store.accept(link.invite, tara.id)).toEqual({ ok: true, planId: plan.id });
    const got = b.store.get().plans[0];
    expect(got.people.map((p) => p.name)).toEqual(['Aru K', 'Tara']);
    expect(new Set(got.people.map((p) => p.id)).size).toBe(2);
    expect(got.people[1].id).toBe('me');
    expect(got.wrapperId).not.toBe('me');
    expect(b.store.accept(link.invite, tara.id)).toEqual({ ok: false, why: 'already-here' });
    const c = await ready(false);
    c.at(T0 + 2 * HOUR);
    expect(c.store.accept(link.invite, tara.id)).toEqual({ ok: false, why: 'closed' });
  });
});

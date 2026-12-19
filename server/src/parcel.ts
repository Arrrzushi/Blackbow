import { apply, createPlan, isTheDay, problemsWith, settle, type NewPlan, type PlanEvent } from '../../src/engine/plan';
import { viewFor } from '../../src/engine/privacy';
import { DAY, isValidZone } from '../../src/engine/time';
import type { PersonId, Plan } from '../../src/engine/types';
import type { Answer, Ask, Card, Trouble, WrapRequest } from '../../src/engine/wire';

/**
 * One plan on the server, with nothing in here about Cloudflare, so the tests
 * can run every possible plan through it.
 *
 * What it guards, beyond the words in an answer:
 *   - Asking to pull or let go never fails and never says why. Doing it twice,
 *     or too late, returns the same kind of answer as doing it once.
 *   - Every request does the same reads and writes in the same order, with
 *     records of the same length, whoever has pulled. There is nothing to time.
 *   - Nothing is pushed to other phones until the last pull. Silence is the
 *     only thing they see, whether one person has pulled or four.
 *   - Choosing a name always works, even if another phone has chosen it. A
 *     refusal would say who has opened the link, and therefore who has not.
 */
export interface Shelf {
  get(): Promise<string | undefined>;
  put(record: string): Promise<void>;
  /** Wakes the parcel at this time, replacing any earlier one. */
  wakeAt(time: number): Promise<void>;
  clear(): Promise<void>;
}

interface Record_ {
  plan: Plan;
  /** Signing key for this plan's device tokens. */
  key: string;
  /** Devices that have pulled, and for whom. Emptied with the pulls. */
  holds: Record<string, PersonId>;
  tiesAt: number | null;
}

export type Reply<T> = { ok: true; value: T; tell: boolean } | { ok: false; why: Trouble };

/** Time for the news to reach every phone before they all tie together. */
export const TIE_DELAY = 1100;
/** How long a finished plan stays before the server forgets it. */
export const KEEP_TIED = 7 * DAY;
export const KEEP_EXPIRED = 2 * DAY;

const PAD = 8192;
const TITLE = 80;
const NAME = 24;
const ITEMS = 40;

const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const whole = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function sign(key: string, words: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', unb64(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(words)));
}

function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export class Parcel {
  private line: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly shelf: Shelf,
    private readonly clock: () => number = Date.now,
  ) {}

  /** One request at a time, so two last pulls cannot miss each other. */
  private queue<T>(work: () => Promise<T>): Promise<T> {
    const turn = this.line.then(work, work);
    this.line = turn.catch(() => undefined);
    return turn;
  }

  private async read(): Promise<Record_ | null> {
    const raw = await this.shelf.get();
    if (!raw) return null;
    const r = JSON.parse(raw) as Record_;
    const plan = settle(r.plan, this.clock());
    return plan === r.plan ? r : { ...r, plan, holds: {} };
  }

  /** Records are padded, so their length says nothing about what is in them. */
  private write(r: Record_): Promise<void> {
    const raw = JSON.stringify(r);
    return this.shelf.put(raw.padEnd(Math.ceil((raw.length + 1) / PAD) * PAD, ' '));
  }

  private answer(r: Record_, device: string, seat: PersonId): Answer {
    const { plan } = r;
    const open = plan.state === 'pulling';
    // The engine sees this device's own pull and no other, so it has nothing else to let slip.
    const view = viewFor({ ...plan, pulled: r.holds[device] === seat ? [seat] : [] }, seat, this.clock());
    return {
      ...this.card(plan),
      createdAt: plan.createdAt,
      endReason: view.endReason ?? null,
      seat,
      pulled: open ? view.you.pulled : null,
      letGo: view.letGo,
      checklist: plan.checklist,
      tiesAt: r.tiesAt,
    };
  }

  private card(plan: Plan): Card {
    return {
      code: plan.id,
      title: plan.title,
      place: plan.place,
      startsAt: plan.startsAt,
      tz: plan.tz,
      deadline: plan.deadline,
      people: plan.people,
      wrapperId: plan.wrapperId,
      paperTurn: plan.paperTurn,
      paperHour: plan.paperHour,
      state: plan.state as Card['state'],
    };
  }

  private async token(r: Record_, seat: PersonId): Promise<{ token: string; device: string }> {
    const device = b64(crypto.getRandomValues(new Uint8Array(12)));
    return { token: `${seat}.${device}.${b64(await sign(r.key, `${seat}.${device}`))}`, device };
  }

  private async who(r: Record_, token: string): Promise<{ seat: PersonId; device: string } | null> {
    const [seat = '', device = '', proof = ''] = token.split('.');
    try {
      return same(unb64(proof), await sign(r.key, `${seat}.${device}`)) && r.plan.people.some((p) => p.id === seat) ? { seat, device } : null;
    } catch {
      return null;
    }
  }

  /** Null when the code already belongs to a plan. */
  wrap(code: string, body: unknown): Promise<Reply<{ token: string; answer: Answer }> | null> {
    return this.queue(async () => ((await this.shelf.get()) === undefined ? this.make(code, body) : null));
  }

  private async make(code: string, body: unknown): Promise<Reply<{ token: string; answer: Answer }>> {
    const now = this.clock();
    const b = (body ?? {}) as Partial<WrapRequest>;
    const bad = { ok: false, why: 'bad-request' } as const;
    if (!text(b.title, TITLE) || !text(b.place, TITLE) || !whole(b.startsAt) || !whole(b.deadline)) return bad;
    if (!text(b.tz, 64) || !isValidZone(b.tz)) return bad;
    if (!whole(b.paperTurn) || b.paperTurn < 0 || b.paperTurn > 9999) return bad;
    if (!Array.isArray(b.names) || b.names.length > 6 || !b.names.every((n) => text(n, NAME) && n.trim())) return bad;
    if (b.startsAt > now + 400 * DAY) return bad;
    const input: NewPlan = {
      id: code,
      title: b.title,
      place: b.place,
      startsAt: b.startsAt,
      tz: b.tz,
      deadline: b.deadline,
      paperTurn: b.paperTurn,
      people: b.names.map((name, i) => ({ id: `p${i}`, name: name.trim() })),
      wrapperId: 'p0',
    };
    if (problemsWith(input, now).length > 0) return bad;
    const plan: Plan = { ...createPlan(input, now), state: 'pulling' };
    const r: Record_ = { plan, key: b64(crypto.getRandomValues(new Uint8Array(32))), holds: {}, tiesAt: null };
    await this.write(r);
    await this.shelf.wakeAt(plan.deadline);
    const { token, device } = await this.token(r, 'p0');
    return { ok: true, value: { token, answer: this.answer(r, device, 'p0') }, tell: false };
  }

  /** For someone holding the link, before they say who they are. */
  look(): Promise<Reply<Card>> {
    return this.queue(async () => {
      const r = await this.read();
      return r ? { ok: true, value: this.card(r.plan), tell: false } : { ok: false, why: 'not-found' };
    });
  }

  join(body: unknown): Promise<Reply<{ token: string; answer: Answer }>> {
    return this.queue(() => this.doJoin(body));
  }

  private async doJoin(body: unknown): Promise<Reply<{ token: string; answer: Answer }>> {
    const r = await this.read();
    if (!r) return { ok: false, why: 'not-found' };
    const seat = ((body ?? {}) as { seat?: unknown }).seat;
    if (!text(seat, 8) || !r.plan.people.some((p) => p.id === seat)) return { ok: false, why: 'bad-request' };
    // Nothing is written down. The server could not say who has joined if it wanted to.
    const { token, device } = await this.token(r, seat);
    return { ok: true, value: { token, answer: this.answer(r, device, seat) }, tell: false };
  }

  mine(token: string): Promise<Reply<Answer>> {
    return this.queue(() => this.doMine(token));
  }

  private async doMine(token: string): Promise<Reply<Answer>> {
    const r = await this.read();
    if (!r) return { ok: false, why: 'not-found' };
    const who = await this.who(r, token);
    return who ? { ok: true, value: this.answer(r, who.device, who.seat), tell: false } : { ok: false, why: 'not-yours' };
  }

  act(token: string, body: unknown): Promise<Reply<Answer>> {
    return this.queue(() => this.doAct(token, body));
  }

  private async doAct(token: string, body: unknown): Promise<Reply<Answer>> {
    const r = await this.read();
    if (!r) return { ok: false, why: 'not-found' };
    const who = await this.who(r, token);
    if (!who) return { ok: false, why: 'not-yours' };
    const ask = readAsk(body);
    if (!ask) return { ok: false, why: 'bad-request' };
    const next = this.after(r, who, ask);
    // Written every time, even when nothing changed. Skipping it would be quicker, and quicker can be heard.
    await this.write(next);
    const ended = next.plan.state !== r.plan.state && next.plan.state !== 'loosened';
    if (ended) await this.shelf.wakeAt(this.forgetAt(next.plan));
    const tell = next.plan.state !== 'pulling' && next.plan !== r.plan;
    return { ok: true, value: this.answer(next, who.device, who.seat), tell };
  }

  private after(r: Record_, { device, seat }: { device: string; seat: PersonId }, ask: Ask): Record_ {
    const now = this.clock();
    const { plan } = r;
    const run = (from: Plan, event: PlanEvent) => apply(from, event, now).plan;
    if (ask.type === 'pull' || ask.type === 'let-go') {
      if (plan.state === 'pulling') {
        if (ask.type === 'let-go' && !ask.quiet) return r;
        const holds = { ...r.holds };
        if (ask.type === 'pull') holds[device] = seat;
        else delete holds[device];
        // A person is in while any of their devices holds on.
        const pulled = plan.people.filter((p) => Object.values(holds).includes(p.id)).map((p) => p.id);
        if (pulled.length < plan.people.length) return { ...r, holds, plan: { ...plan, pulled } };
        return { ...r, holds: {}, plan: { ...plan, state: 'tied', pulled: [] }, tiesAt: now + TIE_DELAY };
      }
      // Meant to be quiet, but it tied first. Letting go now would be in the open, so ask again.
      if (ask.type === 'let-go' && ask.quiet) return r;
      return { ...r, plan: run(plan, { type: ask.type, by: seat }) };
    }
    if ((plan.state !== 'tied' && plan.state !== 'loosened') || plan.letGo.includes(seat) || !isTheDay(plan, now)) return r;
    if (ask.type === 'item-add' && plan.checklist.length >= ITEMS) return r;
    // Each phone opens its own parcel, so here the list is open to everyone from the morning on.
    const open = run({ ...plan, state: 'undone' }, ask);
    return open.checklist === plan.checklist ? r : { ...r, plan: { ...plan, checklist: open.checklist } };
  }

  private forgetAt(plan: Plan): number {
    return plan.state === 'expired' ? (plan.endedAt ?? plan.deadline) + KEEP_EXPIRED : plan.startsAt + KEEP_TIED;
  }

  /** The alarm. First the deadline, which deletes the pulls, then the whole plan. */
  wake(): Promise<{ tell: boolean }> {
    return this.queue(() => this.doWake());
  }

  private async doWake(): Promise<{ tell: boolean }> {
    const raw = await this.shelf.get();
    if (!raw) return { tell: false };
    const was = (JSON.parse(raw) as Record_).plan.state;
    const r = await this.read();
    if (!r) return { tell: false };
    if (r.plan.state !== was) {
      await this.write(r);
      await this.shelf.wakeAt(this.forgetAt(r.plan));
      return { tell: true };
    }
    const next = r.plan.state === 'pulling' ? r.plan.deadline : this.forgetAt(r.plan);
    if (r.plan.state !== 'pulling' && this.clock() >= next) await this.shelf.clear();
    // Woken a touch early. Sleep again.
    else await this.shelf.wakeAt(next);
    return { tell: false };
  }
}

function readAsk(body: unknown): Ask | null {
  const a = (body ?? {}) as { type?: unknown; quiet?: unknown; id?: unknown; text?: unknown };
  switch (a.type) {
    case 'pull':
      return { type: 'pull' };
    case 'let-go':
      return { type: 'let-go', quiet: a.quiet === true };
    case 'item-add':
      return text(a.id, 40) && a.id && text(a.text, TITLE) && a.text.trim() ? { type: 'item-add', id: a.id, text: a.text } : null;
    case 'item-toggle':
    case 'item-remove':
      return text(a.id, 40) ? { type: a.type, id: a.id } : null;
    default:
      return null;
  }
}

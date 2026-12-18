import { hash } from './random';
import { isValidZone } from './time';
import { MAX_PEOPLE, MIN_PEOPLE, type Plan } from './types';

/**
 * An invite is the plan itself, packed into a link. There is no server to look
 * anything up on. It carries what, when, where, who and the paper. It never
 * carries who has pulled.
 */
export interface Invite {
  id: string;
  title: string;
  place: string;
  startsAt: number;
  tz: string;
  deadline: number;
  people: { id: string; name: string }[];
  wrapperId: string;
  paperTurn: number;
}

const VERSION = 1;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = Math.min(4, bytes.length - i + 1);
    for (let c = 0; c < chars; c++) out += ALPHABET[(n >> (18 - c * 6)) & 63];
  }
  return out;
}

function fromBase64Url(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i += 4) {
    const chunk = text.slice(i, i + 4);
    let n = 0;
    for (let c = 0; c < 4; c++) {
      const v = c < chunk.length ? ALPHABET.indexOf(chunk[c]) : 0;
      if (v < 0) throw new Error('bad character');
      n = (n << 6) | v;
    }
    for (let b = 0; b < chunk.length - 1; b++) out.push((n >> (16 - b * 8)) & 255);
  }
  return Uint8Array.from(out);
}

export function encodeInvite(plan: Plan): string {
  const body = JSON.stringify([
    VERSION,
    plan.id,
    plan.title,
    plan.place,
    Math.round(plan.startsAt / 1000),
    plan.tz,
    Math.round(plan.deadline / 1000),
    plan.people.map((p) => [p.id, p.name]),
    plan.people.findIndex((p) => p.id === plan.wrapperId),
    plan.paperTurn,
  ]);
  const payload = toBase64Url(new TextEncoder().encode(body));
  return `${payload}.${hash(payload).toString(36)}`;
}

export type Decoded = { ok: true; invite: Invite } | { ok: false; why: 'damaged' | 'newer-version' };

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isWhole = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);

/** Links come from outside, so nothing in them is trusted. */
export function decodeInvite(text: string): Decoded {
  const damaged: Decoded = { ok: false, why: 'damaged' };
  try {
    const [payload, check] = text.split('.');
    if (!payload || !check || payload.length > 6000) return damaged;
    if (hash(payload).toString(36) !== check) return damaged;
    const body: unknown = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    if (!Array.isArray(body)) return damaged;
    if (isWhole(body[0]) && body[0] > VERSION) return { ok: false, why: 'newer-version' };
    const [version, id, title, place, startsAt, tz, deadline, people, wrapper, paperTurn] = body as unknown[];
    if (version !== VERSION) return damaged;
    if (!isText(id, 64) || !id || !isText(title, 80) || !title.trim() || !isText(place, 80)) return damaged;
    if (!isWhole(startsAt) || !isWhole(deadline) || deadline > startsAt) return damaged;
    if (!isText(tz, 64) || !isValidZone(tz)) return damaged;
    if (!Array.isArray(people) || people.length < MIN_PEOPLE || people.length > MAX_PEOPLE) return damaged;
    const names = people.map((p: unknown) => {
      if (!Array.isArray(p) || !isText(p[0], 64) || !p[0] || !isText(p[1], 40) || !p[1].trim()) throw new Error('bad person');
      return { id: p[0], name: p[1] };
    });
    if (new Set(names.map((p) => p.id)).size !== names.length) return damaged;
    if (!isWhole(wrapper) || !names[wrapper]) return damaged;
    if (!isWhole(paperTurn) || paperTurn < 0 || paperTurn > 9999) return damaged;
    return {
      ok: true,
      invite: {
        id,
        title,
        place,
        startsAt: startsAt * 1000,
        tz,
        deadline: deadline * 1000,
        people: names,
        wrapperId: names[wrapper].id,
        paperTurn,
      },
    };
  } catch {
    return damaged;
  }
}

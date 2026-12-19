import type { ChecklistItem, EndReason, Person, PersonId, Plan } from './types';

/**
 * What travels between a phone and the server. Both sides import this file.
 *
 * An Answer is everything one device may know. It is built in one place on the
 * server (server/src/parcel.ts), and before a plan ties it says nothing about
 * anybody's pull except the asking device's own.
 */
export interface Answer {
  code: string;
  title: string;
  place: string;
  startsAt: number;
  tz: string;
  deadline: number;
  people: Person[];
  wrapperId: PersonId;
  paperTurn: number;
  paperHour: number;
  createdAt: number;
  state: 'pulling' | 'tied' | 'loosened' | 'expired';
  endReason: EndReason | null;
  /** Which person this device acts for. */
  seat: PersonId;
  /** Whether this device has pulled. Null once it no longer matters. */
  pulled: boolean | null;
  /** Filled only after the tie. */
  letGo: PersonId[];
  checklist: ChecklistItem[];
  /** The instant every screen ties the bow, on the server's clock. */
  tiesAt: number | null;
}

/** What someone with the link sees before choosing who they are. */
export type Card = Pick<Answer, 'code' | 'title' | 'place' | 'startsAt' | 'tz' | 'deadline' | 'people' | 'wrapperId' | 'paperTurn' | 'paperHour' | 'state'>;

export interface WrapRequest {
  title: string;
  place: string;
  startsAt: number;
  tz: string;
  deadline: number;
  /** Yours first. */
  names: string[];
  paperTurn: number;
}

export type Ask =
  | { type: 'pull' }
  /** quiet is for an end nobody knows about. The server ignores it if the plan tied meanwhile. */
  | { type: 'let-go'; quiet: boolean }
  | { type: 'item-add'; id: string; text: string }
  | { type: 'item-toggle'; id: string }
  | { type: 'item-remove'; id: string };

export type Trouble = 'not-found' | 'not-yours' | 'bad-request' | 'slow-down';

/** Messages pushed down the live connection. */
export type Push = { type: 'hello'; now: number; echo: number } | { type: 'answer'; answer: Answer } | { type: 'error'; error: Trouble };

/** No vowels, so a code never spells anything, and no 0, 1, or letters that look like them. */
const LETTERS = 'BCDFGHJKMNPQRTVWXYZ23456789';
export const CODE_LENGTH = 8;

export function makeCode(random: (bytes: Uint8Array) => Uint8Array): string {
  let out = '';
  while (out.length < CODE_LENGTH) {
    for (const b of random(new Uint8Array(16))) {
      // Bytes past the last full round would make early letters more likely.
      if (b < 256 - (256 % LETTERS.length) && out.length < CODE_LENGTH) out += LETTERS[b % LETTERS.length];
    }
  }
  return out;
}

/** Reads a code however someone typed it. Null when it cannot be one. */
export function readCode(text: string): string | null {
  const clean = text.toUpperCase().replace(/[\s-]/g, '');
  return clean.length === CODE_LENGTH && [...clean].every((c) => LETTERS.includes(c)) ? clean : null;
}

export const showCode = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/** Turns the server's answer into the plan this phone keeps, with you as `me`. */
export function planFrom(answer: Answer, token: string, me: Person, id: string, before?: Plan): Plan {
  const mine = (p: PersonId) => (p === answer.seat ? me.id : `${answer.code}-${p}`);
  const open = answer.state === 'pulling';
  // Opening, keeping and closing a parcel happen on your own phone.
  const further = before && (before.state === 'undone' || before.state === 'kept' || before.endReason === 'did-not-happen') && answer.state !== 'expired';
  return {
    id,
    title: answer.title,
    place: answer.place,
    startsAt: answer.startsAt,
    tz: answer.tz,
    deadline: answer.deadline,
    people: answer.people.map((p) => (p.id === answer.seat ? { id: me.id, name: me.name } : { id: mine(p.id), name: p.name })),
    wrapperId: mine(answer.wrapperId),
    paperTurn: answer.paperTurn,
    paperHour: answer.paperHour,
    state: further ? before.state : answer.state,
    pulled: open && answer.pulled ? [me.id] : [],
    letGo: answer.letGo.map(mine),
    checklist: answer.checklist,
    createdAt: answer.createdAt,
    ...(further ? { endedAt: before.endedAt, endReason: before.endReason } : answer.endReason ? { endReason: answer.endReason, endedAt: before?.endedAt ?? answer.deadline } : {}),
    shared: { code: answer.code, token, seat: answer.seat },
    ...(before?.celebrated ? { celebrated: true } : {}),
  };
}


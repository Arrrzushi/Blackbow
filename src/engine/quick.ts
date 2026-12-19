import { motifFor, type MotifName } from './motifs';
import { addDays, deadlineOptions, formatClock, formatWhen, HOUR, MINUTE, toEpoch, wallTime, type WallTime } from './time';
import type { Person, Plan } from './types';

/** A time worth offering, in the plan's own zone. */
export interface Offer {
  at: number;
  label: string;
}

type Slot = [day: 'today' | 'tomorrow' | 'fri' | 'sat' | 'sun', hour: number, minute?: number];

/** When people usually do these things. */
const HABITS: Partial<Record<MotifName, Slot[]>> = {
  chai: [['today', 11], ['today', 17], ['tomorrow', 8], ['tomorrow', 17]],
  film: [['today', 21], ['fri', 21], ['sat', 18], ['tomorrow', 21]],
  football: [['sun', 7], ['today', 18], ['sat', 7], ['tomorrow', 18]],
  shuttle: [['sun', 7], ['today', 19], ['sat', 7], ['tomorrow', 19]],
  racket: [['sun', 7], ['today', 18], ['sat', 7], ['tomorrow', 18]],
  cricket: [['sun', 7], ['sat', 7], ['today', 16], ['tomorrow', 16]],
  kite: [['today', 16], ['sat', 16], ['sun', 16]],
  mountain: [['sat', 5], ['sun', 5], ['tomorrow', 6]],
  shoe: [['tomorrow', 6], ['today', 19], ['sun', 6]],
  swim: [['sat', 8], ['sun', 8], ['tomorrow', 7]],
  egg: [['tomorrow', 9], ['sat', 10], ['sun', 10]],
  book: [['today', 17], ['tomorrow', 11], ['sun', 11]],
  bag: [['sat', 12], ['sun', 11], ['tomorrow', 17]],
  leaf: [['sat', 16], ['sun', 10], ['sun', 16]],
  moon: [['today', 22], ['fri', 22], ['sat', 22]],
  music: [['fri', 20], ['sat', 20], ['today', 20]],
  drink: [['today', 20], ['fri', 20], ['sat', 20]],
};
const USUAL: Slot[] = [['today', 19, 30], ['tomorrow', 19, 30], ['fri', 20], ['sat', 12], ['sun', 11]];

const WEEK = { sun: 0, fri: 5, sat: 6 } as const;
const weekdayOf = (w: WallTime) => new Date(Date.UTC(w.year, w.month - 1, w.day)).getUTCDay();

function epochOf([day, hour, minute = 0]: Slot, now: number, tz: string): number {
  const today = wallTime(now, tz);
  const on = (days: number) => toEpoch({ ...addDays(today, days), hour, minute }, tz);
  if (day === 'today') return on(0);
  if (day === 'tomorrow') return on(1);
  const ahead = (WEEK[day] - weekdayOf(today) + 7) % 7;
  const at = on(ahead);
  // "Sunday" said late on a Sunday means the next one.
  return at > now + 2 * HOUR ? at : on(ahead + 7);
}

/** A few good times for this plan, soonest first. Never one that is too soon to gather anybody. */
export function offersFor(title: string, now: number, tz: string): Offer[] {
  const motif = motifFor(title);
  const slots = [...((motif && HABITS[motif]) || []), ...USUAL];
  const seen = new Set<number>();
  const out: Offer[] = [];
  for (const slot of slots) {
    const at = epochOf(slot, now, tz);
    if (at < now + HOUR || seen.has(at)) continue;
    seen.add(at);
    out.push({ at, label: formatWhen(at, tz, now) });
    if (out.length === 4) break;
  }
  return out.sort((a, b) => a.at - b.at);
}

export interface Quick {
  id: 'chai' | 'film' | 'football';
  title: string;
  startsAt: number;
}

/** Three plans ready to go, worded for the time it is. */
export function quickPlans(now: number, tz: string): Quick[] {
  const { hour } = wallTime(now, tz);
  const soon = Math.ceil((now + 45 * MINUTE) / (15 * MINUTE)) * 15 * MINUTE;
  const night = hour >= 22 || hour < 6;
  const filmLate = hour >= 20;
  return [
    night ? { id: 'chai', title: hour < 6 ? 'Chai today' : 'Chai tomorrow', startsAt: epochOf([hour < 6 ? 'today' : 'tomorrow', 17], now, tz) } : { id: 'chai', title: 'Chai now', startsAt: soon },
    { id: 'film', title: filmLate ? 'Film tomorrow' : 'Film tonight', startsAt: epochOf([filmLate ? 'tomorrow' : 'today', 21], now, tz) },
    { id: 'football', title: 'Football on Sunday', startsAt: epochOf(['sun', 7], now, tz) },
  ];
}

/** Other times the same words would still be true at. */
export function quickTimes(q: Quick, now: number, tz: string): Offer[] {
  const steps = q.id === 'chai' ? [0, 0.5, 1] : q.id === 'film' ? [-1, 0, 1] : [0, 2, 10];
  return steps
    .map((h) => q.startsAt + h * HOUR)
    .filter((at) => at > now + 40 * MINUTE)
    .map((at) => ({ at, label: formatClock(wallTime(at, tz)) }));
}

/** The latest sensible moment for the last pull. Short plans get short deadlines. */
export function quickDeadline(startsAt: number, tz: string, now: number): number {
  const ahead = startsAt - now;
  if (ahead < 3 * HOUR) return startsAt - 15 * MINUTE;
  if (ahead < 14 * HOUR) return startsAt - 2 * HOUR;
  const options = deadlineOptions(startsAt, tz, now);
  return (options.find((o) => o.id === 'night-before') ?? options[0]).at;
}

/** Whoever you last made a plan with, or the first few people on your list. */
export function lastCrew(plans: Plan[], people: Person[], me: string): string[] {
  const known = new Set(people.map((p) => p.id));
  const recent = [...plans].sort((a, b) => b.createdAt - a.createdAt);
  for (const plan of recent) {
    const crew = plan.people.filter((p) => p.id !== me && known.has(p.id)).map((p) => p.id);
    if (crew.length > 0) return crew.slice(0, 5);
  }
  return people.slice(0, 3).map((p) => p.id);
}

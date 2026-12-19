/** Time zone maths on top of Intl. Plans store instants plus an IANA zone, never offsets. */

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = partsFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    partsFormatters.set(tz, f);
  }
  return f;
}

export function isValidZone(tz: string): boolean {
  try {
    partsFormatter(tz);
    return true;
  } catch {
    return false;
  }
}

export function deviceZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function wallTime(epoch: number, tz: string): WallTime {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(tz).formatToParts(new Date(epoch))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    // Some engines print midnight as 24 even when asked for h23.
    hour: out.hour % 24,
    minute: out.minute,
  };
}

function offsetAt(epoch: number, tz: string): number {
  const w = wallTime(epoch, tz);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  return asUtc - Math.floor(epoch / MINUTE) * MINUTE;
}

/**
 * Wall clock in a zone to an instant. When clocks go back and a time happens
 * twice, the first one wins. When clocks go forward and a time never happens,
 * the result lands just after the jump.
 */
export function toEpoch(w: WallTime, tz: string): number {
  const guess = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  const before = offsetAt(guess - DAY, tz);
  const after = offsetAt(guess + DAY, tz);
  const matches = [guess - before, guess - after].filter((e) => offsetAt(e, tz) === guess - e);
  if (matches.length > 0) return Math.min(...matches);
  return guess - before;
}

/** Days since 1970 on the calendar of that zone. Differences are whole calendar days. */
export function dayNumber(epoch: number, tz: string): number {
  const w = wallTime(epoch, tz);
  return Math.round(Date.UTC(w.year, w.month - 1, w.day) / DAY);
}

export function addDays(w: WallTime, days: number): WallTime {
  const d = new Date(Date.UTC(w.year, w.month - 1, w.day + days));
  return { ...w, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export type DeadlineId = 'hour-before' | 'morning-of' | 'night-before' | 'two-nights' | 'day-from-now';

export interface DeadlineOption {
  id: DeadlineId;
  label: string;
  at: number;
}

/** Sensible cut-offs that are still ahead of us and before the plan starts. */
export function deadlineOptions(startsAt: number, tz: string, now: number): DeadlineOption[] {
  const start = wallTime(startsAt, tz);
  const at = (days: number, hour: number) => toEpoch({ ...addDays(start, days), hour, minute: 0 }, tz);
  const all: DeadlineOption[] = [
    { id: 'hour-before', label: 'An hour before', at: startsAt - HOUR },
    { id: 'morning-of', label: 'That morning', at: at(0, 9) },
    { id: 'night-before', label: 'The night before', at: at(-1, 21) },
    { id: 'two-nights', label: 'Two nights before', at: at(-2, 21) },
    { id: 'day-from-now', label: 'A day from now', at: now + DAY },
  ];
  const usable = all.filter((o) => o.at >= now + 10 * MINUTE && o.at <= startsAt - 30 * MINUTE);
  if (usable.length > 0) return usable;
  return [{ id: 'hour-before', label: 'When it starts', at: startsAt }];
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function weekday(w: WallTime): string {
  return WEEKDAYS[new Date(Date.UTC(w.year, w.month - 1, w.day)).getUTCDay()];
}

export function monthName(w: WallTime): string {
  return MONTHS[w.month - 1];
}

export function formatClock(w: Pick<WallTime, 'hour' | 'minute'>): string {
  const h = w.hour % 12 === 0 ? 12 : w.hour % 12;
  const m = w.minute === 0 ? '' : `:${String(w.minute).padStart(2, '0')}`;
  return `${h}${m} ${w.hour < 12 ? 'am' : 'pm'}`;
}

export function formatDay(epoch: number, tz: string, now: number): string {
  const diff = dayNumber(epoch, tz) - dayNumber(now, tz);
  const w = wallTime(epoch, tz);
  if (diff === 0) return w.hour >= 18 ? 'Tonight' : 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  const year = w.year === wallTime(now, tz).year ? '' : ` ${w.year}`;
  return `${weekday(w)} ${w.day} ${monthName(w)}${year}`;
}

export function formatWhen(epoch: number, tz: string, now: number): string {
  return `${formatDay(epoch, tz, now)}, ${formatClock(wallTime(epoch, tz))}`;
}

/** Same phrase for use in the middle of a sentence. */
export function formatWhenInline(epoch: number, tz: string, now: number): string {
  return formatWhen(epoch, tz, now).replace(/^(Tonight|Today|Tomorrow|Yesterday)/, (s) => s.toLowerCase());
}

export function zoneCity(tz: string): string {
  const city = tz.split('/').pop() ?? tz;
  // Older zone databases still ship the old spelling.
  return (city === 'Calcutta' ? 'Kolkata' : city).replace(/_/g, ' ');
}

export interface Countdown {
  big: string;
  small: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function countdown(ms: number): Countdown {
  if (ms <= 0) return { big: 'Now', small: '' };
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  const minutes = Math.floor((ms % HOUR) / MINUTE);
  if (days > 0) return { big: plural(days, 'day'), small: hours ? `and ${plural(hours, 'hour')}` : '' };
  if (hours > 0) return { big: plural(hours, 'hour'), small: minutes ? `and ${plural(minutes, 'minute')}` : '' };
  return { big: minutes > 0 ? plural(minutes, 'minute') : 'Under a minute', small: '' };
}

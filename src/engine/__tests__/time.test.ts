import { describe, expect, it } from 'vitest';
import { countdown, DAY, dayNumber, deadlineOptions, formatWhen, HOUR, MINUTE, toEpoch, wallTime, zoneCity } from '../time';

const wall = (year: number, month: number, day: number, hour: number, minute = 0) => ({ year, month, day, hour, minute });

describe('wall clock to instant', () => {
  it.each([
    ['Asia/Kolkata', Date.UTC(2026, 11, 18, 14, 0), wall(2026, 12, 18, 19, 30)],
    ['Asia/Kathmandu', Date.UTC(2026, 11, 18, 13, 45), wall(2026, 12, 18, 19, 30)],
    ['America/New_York', Date.UTC(2026, 11, 19, 0, 30), wall(2026, 12, 18, 19, 30)],
    ['Pacific/Kiritimati', Date.UTC(2026, 11, 18, 5, 30), wall(2026, 12, 18, 19, 30)],
    ['UTC', Date.UTC(2026, 0, 1, 0, 0), wall(2026, 1, 1, 0, 0)],
  ])('%s', (tz, epoch, w) => {
    expect(toEpoch(w, tz)).toBe(epoch);
    expect(wallTime(epoch, tz)).toEqual(w);
  });

  it('a time skipped by clocks going forward lands after the jump', () => {
    // New York, 8 March 2026: 2:00 becomes 3:00.
    const e = toEpoch(wall(2026, 3, 8, 2, 30), 'America/New_York');
    expect(wallTime(e, 'America/New_York')).toEqual(wall(2026, 3, 8, 3, 30));
  });
  it('a time that happens twice picks the first', () => {
    // London, 25 October 2026: 1:30 happens in BST, then again in GMT.
    expect(toEpoch(wall(2026, 10, 25, 1, 30), 'Europe/London')).toBe(Date.UTC(2026, 9, 25, 0, 30));
  });
  it('round trips every hour across a year with both changes', () => {
    for (const tz of ['Europe/London', 'America/New_York', 'Australia/Lord_Howe', 'Asia/Kolkata']) {
      for (let e = Date.UTC(2026, 0, 1); e < Date.UTC(2027, 0, 1); e += 7 * HOUR) {
        const w = wallTime(e, tz);
        expect(wallTime(toEpoch(w, tz), tz)).toEqual(w);
      }
    }
  });
});

describe('deadlines', () => {
  const tz = 'Europe/London';
  it('the night before is 9 pm on the wall even when the clocks change that night', () => {
    const start = toEpoch(wall(2026, 3, 29, 12), tz);
    const night = deadlineOptions(start, tz, start - 5 * DAY).find((o) => o.id === 'night-before');
    expect(wallTime(night!.at, tz)).toEqual(wall(2026, 3, 28, 21));
    expect(start - night!.at).toBe(14 * HOUR);
  });
  it('never offers one in the past or after the start', () => {
    const start = toEpoch(wall(2026, 12, 18, 20), tz);
    for (let lead = 20 * MINUTE; lead < 6 * DAY; lead += 47 * MINUTE) {
      const now = start - lead;
      const options = deadlineOptions(start, tz, now);
      expect(options.length).toBeGreaterThan(0);
      for (const o of options) {
        expect(o.at).toBeGreaterThan(now);
        expect(o.at).toBeLessThanOrEqual(start);
      }
    }
  });
});

describe('words', () => {
  const tz = 'Asia/Kolkata';
  const now = toEpoch(wall(2026, 12, 18, 12), tz);
  it('names near days and dates far ones', () => {
    expect(formatWhen(toEpoch(wall(2026, 12, 18, 19, 30), tz), tz, now)).toBe('Tonight, 7:30 pm');
    expect(formatWhen(toEpoch(wall(2026, 12, 19, 9), tz), tz, now)).toBe('Tomorrow, 9 am');
    expect(formatWhen(toEpoch(wall(2026, 12, 26, 0, 5), tz), tz, now)).toBe('Sat 26 Dec, 12:05 am');
    expect(formatWhen(toEpoch(wall(2027, 1, 2, 12), tz), tz, now)).toBe('Sat 2 Jan 2027, 12 pm');
  });
  it('counts calendar days in the zone of the plan', () => {
    const late = toEpoch(wall(2026, 12, 18, 23, 59), tz);
    expect(dayNumber(late + MINUTE, tz) - dayNumber(late, tz)).toBe(1);
    expect(dayNumber(late + MINUTE, 'UTC') - dayNumber(late, 'UTC')).toBe(0);
  });
  it('counts down', () => {
    expect(countdown(2 * DAY + 4 * HOUR)).toEqual({ big: '2 days', small: 'and 4 hours' });
    expect(countdown(HOUR)).toEqual({ big: '1 hour', small: '' });
    expect(countdown(30_000).big).toBe('Under a minute');
    expect(countdown(-1).big).toBe('Now');
  });
  it('tidies zone names', () => {
    expect(zoneCity('Asia/Calcutta')).toBe('Kolkata');
    expect(zoneCity('America/New_York')).toBe('New York');
  });
});

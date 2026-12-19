import { describe, expect, it } from 'vitest';
import { lastCrew, offersFor, quickDeadline, quickPlans, quickTimes } from '../quick';
import { DAY, dayNumber, formatWhen, HOUR, MINUTE, toEpoch, wallTime } from '../time';
import type { Plan } from '../types';

const tz = 'Asia/Kolkata';
const at = (day: number, hour: number, minute = 0) => toEpoch({ year: 2026, month: 12, day, hour, minute }, tz);
const hours = Array.from({ length: 24 * 7 }, (_, i) => at(14, 0, 7) + i * HOUR);

describe('quick plans', () => {
  it('are worded for the time it is', () => {
    const titles = (now: number) => quickPlans(now, tz).map((q) => `${q.title}: ${formatWhen(q.startsAt, tz, now)}`);
    // Friday afternoon.
    expect(titles(at(18, 16, 10))).toEqual(['Chai now: Today, 5 pm', 'Film tonight: Tonight, 9 pm', 'Football on Sunday: Sun 20 Dec, 7 am']);
    expect(titles(at(18, 23))).toEqual(['Chai tomorrow: Tomorrow, 5 pm', 'Film tomorrow: Tomorrow, 9 pm', 'Football on Sunday: Sun 20 Dec, 7 am']);
    // Sunday at noon means the Sunday after.
    expect(titles(at(20, 12))[2]).toBe('Football on Sunday: Sun 27 Dec, 7 am');
  });
  it('can always be pulled in time, at any hour of any day', () => {
    for (const now of hours) {
      for (const q of quickPlans(now, tz)) {
        const deadline = quickDeadline(q.startsAt, tz, now);
        expect(q.startsAt).toBeGreaterThan(now + 40 * MINUTE);
        expect(deadline).toBeGreaterThan(now + 20 * MINUTE);
        expect(deadline).toBeLessThan(q.startsAt);
        expect(q.startsAt).toBeLessThan(now + 8 * DAY);
        const times = quickTimes(q, now, tz);
        expect(times.map((t) => t.at)).toContain(q.startsAt);
        // The title names the day, so every time on offer stays on it.
        for (const t of times) expect(dayNumber(t.at, tz)).toBe(dayNumber(q.startsAt, tz));
      }
    }
  });
});

describe('offered times', () => {
  it('suit the plan', () => {
    const now = at(18, 14);
    expect(offersFor('Film night', now, tz).map((o) => o.label)).toEqual(['Tonight, 7:30 pm', 'Tonight, 9 pm', 'Tomorrow, 6 pm', 'Tomorrow, 9 pm']);
    expect(wallTime(offersFor('trek', now, tz)[0].at, tz).hour).toBeLessThan(21);
    expect(offersFor('badminton', now, tz).some((o) => o.label.includes('7 am'))).toBe(true);
  });
  it('are in order, different, and never too soon', () => {
    for (const now of hours) {
      for (const title of ['chai', 'film', 'trek', 'whatever', 'football', 'breakfast']) {
        const offers = offersFor(title, now, tz);
        expect(offers.length).toBeGreaterThanOrEqual(3);
        expect(new Set(offers.map((o) => o.label)).size).toBe(offers.length);
        offers.forEach((o, i) => {
          expect(o.at).toBeGreaterThanOrEqual(now + HOUR);
          if (i) expect(o.at).toBeGreaterThan(offers[i - 1].at);
        });
      }
    }
  });
});

describe('who to ask', () => {
  const people = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
  const plan = (createdAt: number, ids: string[]) => ({ createdAt, people: ids.map((id) => ({ id, name: id })) }) as Plan;
  it('is whoever you last planned with, if they are still on your list', () => {
    expect(lastCrew([plan(1, ['me', 'a']), plan(5, ['me', 'd', 'b'])], people, 'me')).toEqual(['d', 'b']);
    expect(lastCrew([plan(5, ['me', 'gone']), plan(1, ['me', 'c'])], people, 'me')).toEqual(['c']);
    expect(lastCrew([], people, 'me')).toEqual(['a', 'b', 'c']);
    expect(lastCrew([], [], 'me')).toEqual([]);
  });
});

import { apply, createPlan, settle, type PlanEvent } from '../engine/plan';
import { addDays, DAY, HOUR, MINUTE, toEpoch, wallTime } from '../engine/time';
import type { Person, Plan } from '../engine/types';

/** Invented people. Every screen that shows them says so. */
export const SAMPLE_PEOPLE: Person[] = [
  { id: 'sample-meera', name: 'Meera', sample: true },
  { id: 'sample-kabir', name: 'Kabir', sample: true },
  { id: 'sample-zoya', name: 'Zoya', sample: true },
  { id: 'sample-dev', name: 'Dev', sample: true },
  { id: 'sample-ananya', name: 'Ananya', sample: true },
];

interface Seed {
  id: string;
  title: string;
  place: string;
  with: number[];
  /** Days from now and wall clock hour. */
  day: number;
  hour: number;
  minute?: number;
  deadlineBefore: number;
  madeAgo: number;
  script: PlanEvent[];
  checklist?: [string, boolean][];
}

export function samplePlans(me: Person, now: number, tz: string): Plan[] {
  const person = (i: number) => SAMPLE_PEOPLE[i];
  const pull = (by: string): PlanEvent => ({ type: 'pull', by });
  const today = wallTime(now, tz);
  const seeds: Seed[] = [
    {
      id: 'sample-momos',
      title: 'Momos and a long walk',
      place: 'Majnu ka Tilla, gate 2',
      with: [0, 1],
      day: 1,
      hour: 18,
      minute: 30,
      deadlineBefore: 5 * HOUR,
      madeAgo: 2 * HOUR,
      // Everyone but you, so your pull ties it.
      script: [{ type: 'hand-out' }, pull(person(0).id), pull(person(1).id)],
    },
    {
      id: 'sample-badminton',
      title: 'Badminton, losers buy chai',
      place: 'Siri Fort, court 4',
      with: [1, 2, 3, 4],
      day: 4,
      hour: 7,
      deadlineBefore: 12 * HOUR,
      madeAgo: 5 * HOUR,
      script: [{ type: 'hand-out' }, pull(person(1).id), pull(person(2).id)],
    },
    {
      id: 'sample-terrace',
      title: 'Terrace film night',
      place: 'Zoya’s roof, bring a blanket',
      with: [2, 0, 4],
      day: 8,
      hour: 21,
      deadlineBefore: 2 * DAY,
      madeAgo: DAY,
      script: [{ type: 'hand-out' }, pull(me.id), pull(person(2).id), pull(person(0).id), pull(person(4).id)],
    },
    {
      id: 'sample-flea',
      title: 'Book market on Sunday',
      place: 'Mahila Haat, Daryaganj',
      with: [4, 3],
      day: -6,
      hour: 11,
      deadlineBefore: 14 * HOUR,
      madeAgo: 10 * DAY,
      script: [{ type: 'hand-out' }, pull(me.id), pull(person(4).id), pull(person(3).id)],
      checklist: [['Tote bags', true], ['Cash, small notes', true]],
    },
    {
      id: 'sample-dosa',
      title: 'Dosas before work',
      place: 'Saravana Bhavan, CP',
      with: [0],
      day: -17,
      hour: 8,
      deadlineBefore: 11 * HOUR,
      madeAgo: 20 * DAY,
      script: [{ type: 'hand-out' }, pull(me.id), pull(person(0).id)],
      checklist: [['Get there before the line', false]],
    },
    {
      id: 'sample-kites',
      title: 'Kites and ice cream',
      place: 'India Gate, by the carts',
      with: [1, 2, 3],
      day: -31,
      hour: 16,
      deadlineBefore: DAY,
      madeAgo: 35 * DAY,
      script: [{ type: 'hand-out' }, pull(me.id), pull(person(1).id), pull(person(2).id), pull(person(3).id)],
      checklist: [['Thread', true], ['Tape for the kite Dev breaks', true]],
    },
  ];

  return seeds.map((s) => {
    const startsAt = toEpoch({ ...addDays(today, s.day), hour: s.hour, minute: s.minute ?? 0 }, tz);
    const born = now - s.madeAgo;
    let plan = createPlan(
      {
        id: s.id,
        title: s.title,
        place: s.place,
        startsAt,
        tz,
        deadline: startsAt - s.deadlineBefore,
        people: [me, ...s.with.map(person)],
        wrapperId: s.with.length > 3 ? person(s.with[0]).id : me.id,
        sample: true,
      },
      born,
    );
    const run = (event: PlanEvent, at: number) => {
      const r = apply(plan, event, at);
      if (!r.ok) throw new Error(`sample ${s.id}: ${event.type} ${r.why}`);
      plan = r.plan;
    };
    s.script.forEach((e, i) => run(e, born + i * MINUTE));
    if (s.day < 0) {
      run({ type: 'untie', by: me.id }, startsAt);
      s.checklist?.forEach(([text, done], i) => {
        run({ type: 'item-add', id: `${s.id}-${i}`, text }, startsAt);
        if (done) run({ type: 'item-toggle', id: `${s.id}-${i}` }, startsAt);
      });
      run({ type: 'keep' }, startsAt + 3 * HOUR);
    }
    // The ones that tied before you arrived have nothing left to show you.
    return settle(plan.state === 'pulling' ? plan : { ...plan, celebrated: true }, now);
  });
}

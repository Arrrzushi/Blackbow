import type { PlanView } from '../engine/privacy';
import { isTheDay } from '../engine/plan';
import { countdown, DAY, deviceZone, formatWhen, formatWhenInline, zoneCity } from '../engine/time';
import type { Person, Plan } from '../engine/types';

export function listNames(names: string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function nameOf(plan: Plan, id: string, me: Person | null): string {
  if (id === me?.id) return 'You';
  return plan.people.find((p) => p.id === id)?.name ?? 'Someone';
}

/** Names with you first, as in "You, Meera and Kabir". */
export function namesOf(plan: Plan, ids: string[], me: Person | null): string {
  const sorted = [...ids].sort((a, b) => Number(b === me?.id) - Number(a === me?.id));
  return listNames(sorted.map((id) => nameOf(plan, id, me)));
}

export function whenLine(plan: Pick<Plan, 'startsAt' | 'tz'>, now: number, deviceTz: string): string {
  const there = formatWhen(plan.startsAt, plan.tz, now);
  if (plan.tz === deviceTz) return there;
  const here = formatWhenInline(plan.startsAt, deviceTz, now);
  const same = formatWhenInline(plan.startsAt, plan.tz, now) === here;
  return same ? there : `${there} in ${zoneCity(plan.tz)} (${here} for you)`;
}

/** One line under a title on the table. Times never break before am or pm. */
export const statusLine = (plan: Plan, view: PlanView, me: Person | null, now: number) => status(plan, view, me, now).replace(/ (am|pm)\b/g, '\u00a0$1');

function status(plan: Plan, view: PlanView, me: Person | null, now: number): string {
  const when = formatWhen(plan.startsAt, plan.tz, now);
  switch (view.state) {
    case 'wrapped':
      return 'Not handed out yet';
    case 'pulling': {
      const left = plan.deadline - now;
      if (left <= 0) return 'Time’s up. Checking';
      if (left < DAY) return `${countdown(left).big.replace('Under a minute', 'A moment')} left${view.you.pulled ? '. You’re in' : ' to pull'}`;
      return `${view.you.pulled ? 'You’re in. Ties by' : 'Pull by'} ${formatWhenInline(plan.deadline, deviceZone(), now)}`;
    }
    case 'tied': {
      if (!plan.celebrated) return 'It tied. Come and see';
      if (isTheDay(plan, now)) return now >= plan.startsAt ? 'On now. Open it' : `${when}. Open it`;
      return `On in ${countdown(plan.startsAt - now).big}`;
    }
    case 'loosened':
      return `${namesOf(plan, view.letGo, me)} let go. ${when}`;
    case 'undone':
      return now >= plan.startsAt ? 'Did it happen?' : `Open. ${when}`;
    case 'kept':
      return `Kept. ${when}`;
    case 'expired':
      return view.endReason === 'deadline' ? 'Didn’t tie' : view.endReason === 'let-go' ? 'Came apart' : 'Didn’t happen';
  }
}

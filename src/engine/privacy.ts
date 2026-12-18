import { holders, isTheDay, settle } from './plan';
import type { EndReason, PersonId, Plan, PlanState } from './types';

/**
 * What one person may know about a plan.
 *
 * The promise: before a plan ties, and after it fails to tie, nobody can work
 * out from the app whether any other single person pulled. Put as a rule that
 * can be tested: for every viewer, every screen they can be shown, and every
 * other person, there must be a world where that person pulled and a world
 * where they did not, both of which look exactly like this screen.
 *
 * Let m be the number of other people and k how many of them have pulled.
 *
 * 1. A bare count breaks the rule at both ends. k = 0 says nobody has, and
 *    k = m says everybody has.
 * 2. Hiding the count only when k = 0 does not help. A missing number is also a
 *    message, and it would mean zero.
 * 3. So the two values at each end have to look the same. 0 and 1 both show
 *    nothing. m - 1 and m both show "at least m - 1".
 * 4. That needs a middle. With m = 2 the bottom pair {0,1} and the top pair
 *    {1,2} overlap and nothing is left to say, so groups of three or fewer
 *    never see a count.
 * 5. The count leaves the viewer out. Counting them in would only hide the
 *    arithmetic, since they know their own answer.
 * 6. A count that ticks up live would point at whoever just put their phone
 *    down. It is refreshed once an hour.
 *
 * One thing no design can hide: with two people, if you pulled and it did not
 * tie, you know. The result itself says so. The wrap flow says this up front.
 */
export type Progress =
  | { kind: 'hidden'; why: 'small-group' | 'too-few' }
  | { kind: 'at-least'; others: number; asOf: number };

export interface PlanView {
  id: string;
  state: PlanState;
  endReason?: EndReason;
  progress: Progress | null;
  you: {
    isIn: boolean;
    pulled: boolean;
    letGo: boolean;
    canPull: boolean;
    canLetGo: boolean;
    /** True once letting go would be seen by the group. */
    letGoShows: boolean;
    canUntie: boolean;
  };
  /** Names who let go in the open, after the plan tied. */
  letGo: PersonId[];
  holding: PersonId[];
}

export function progressFor(plan: Plan, viewer: PersonId): Progress {
  const others = plan.people.filter((p) => p.id !== viewer).length;
  if (others < 3) return { kind: 'hidden', why: 'small-group' };
  const snapshot = plan.hourly;
  const pulled = snapshot ? snapshot.pulled.filter((id) => id !== viewer).length : 0;
  if (!snapshot || pulled < 2) return { kind: 'hidden', why: 'too-few' };
  return { kind: 'at-least', others: Math.min(pulled, others - 1), asOf: snapshot.at };
}

export function viewFor(raw: Plan, viewer: PersonId, now: number): PlanView {
  const plan = settle(raw, now);
  const isIn = plan.people.some((p) => p.id === viewer);
  const before = plan.state === 'pulling';
  const after = plan.state === 'tied' || plan.state === 'loosened';
  const letGo = plan.letGo.includes(viewer);
  const pulled = before && plan.pulled.includes(viewer);
  const open = now < plan.startsAt;
  const publicLetGo = after || plan.endReason === 'let-go' || plan.state === 'undone';
  return {
    id: plan.id,
    state: plan.state,
    endReason: plan.endReason,
    progress: before ? progressFor(plan, viewer) : null,
    you: {
      isIn,
      pulled,
      letGo,
      canPull: isIn && ((before && !pulled) || (plan.state === 'loosened' && letGo && open)),
      canLetGo: isIn && (pulled || (after && !letGo && open)),
      letGoShows: after,
      canUntie: isIn && after && !letGo && isTheDay(plan, now),
    },
    letGo: publicLetGo ? [...plan.letGo] : [],
    holding: after || plan.state === 'undone' || plan.state === 'kept' ? holders(plan).map((p) => p.id) : [],
  };
}

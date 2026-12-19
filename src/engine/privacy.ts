import { holders, isTheDay, settle } from './plan';
import type { EndReason, PersonId, Plan, PlanState } from './types';

/**
 * What one person may know about a plan.
 *
 * The promise: before a plan ties, and after it fails to tie, nobody can work
 * out from the app whether anybody else pulled.
 *
 * The rule that keeps it is blunt. Until everyone has pulled, what you are shown
 * depends on your own pull and on nothing else. Not a name, not a count, not
 * "nearly there".
 *
 * Why not a careful count? An earlier version showed "at least two others", with
 * both ends blurred so it gave nobody away to any single person. It does give
 * people away to two friends who compare their screens, and to one person who
 * opens the link under two names. The difference between two blurred numbers is
 * sharp. The tests keep that design around to show that it fails.
 *
 * One thing no design can hide: if everyone but one person compares notes, the
 * plan not tying says the rest. With two people that is already the case, and
 * the wrap flow says so up front.
 */
export interface PlanView {
  id: string;
  state: PlanState;
  endReason?: EndReason;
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
    you: {
      isIn,
      pulled,
      letGo,
      canPull: isIn && ((before && !pulled && now < plan.deadline) || (plan.state === 'loosened' && letGo && open)),
      canLetGo: isIn && ((pulled && now < plan.deadline) || (after && !letGo && open)),
      letGoShows: after,
      canUntie: isIn && after && !letGo && isTheDay(plan, now),
    },
    letGo: publicLetGo ? [...plan.letGo] : [],
    holding: after || plan.state === 'undone' || plan.state === 'kept' ? holders(plan).map((p) => p.id) : [],
  };
}

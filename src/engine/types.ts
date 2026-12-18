export type PersonId = string;

export interface Person {
  id: PersonId;
  name: string;
  /** Sample people are invented and always labelled on screen. */
  sample?: boolean;
}

/**
 * wrapped   written, paper on, ends not handed out yet
 * pulling   everyone holds an end, nobody can see who has pulled
 * tied      every end was pulled before the deadline
 * loosened  tied, then at least one person let go in the open
 * undone    untied on the day, details are out
 * kept      it happened, the bow is on the shelf
 * expired   it did not tie, fell apart, or did not happen
 */
export type PlanState =
  | 'wrapped'
  | 'pulling'
  | 'tied'
  | 'loosened'
  | 'undone'
  | 'kept'
  | 'expired';

export type EndReason = 'deadline' | 'let-go' | 'did-not-happen';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

/** What the group may learn about pulls, refreshed on the hour only. */
export interface HourlyCount {
  at: number;
  pulled: PersonId[];
}

export interface Plan {
  id: string;
  title: string;
  place: string;
  /** Instant the plan starts, epoch ms. */
  startsAt: number;
  /** IANA zone the plan happens in. Wall clock text always uses this zone. */
  tz: string;
  /** Instant after which the ribbon can no longer tie, epoch ms. */
  deadline: number;
  people: Person[];
  wrapperId: PersonId;
  /** How many times the wrapper asked for different paper. */
  paperTurn: number;
  /** Hour on the wall when it was wrapped. Fixed, so moving a plan never swaps its paper. */
  paperHour: number;
  state: PlanState;
  /** Private. Never leaves the engine except through viewFor. Emptied when the plan ties or expires. */
  pulled: PersonId[];
  hourly: HourlyCount | null;
  /** Public. Only ever filled after the plan has tied. */
  letGo: PersonId[];
  checklist: ChecklistItem[];
  createdAt: number;
  endedAt?: number;
  endReason?: EndReason;
  sample?: boolean;
}

export const MIN_PEOPLE = 2;
export const MAX_PEOPLE = 6;

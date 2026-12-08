export const AGES = ["child", "adult", "senior"] as const;
export type Age = (typeof AGES)[number];

export const PLACE_KINDS = ["school", "work", "market", "hospital"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

/** Where a contact happens. Schools and workplaces can be closed, homes and the town cannot. */
export const LAYERS = ["home", "school", "work", "town"] as const;
export type Layer = (typeof LAYERS)[number];

export const MEASURES = ["test", "trace", "isolate", "mask", "vaccine", "closeSchools", "closeWork", "beds"] as const;
export type Measure = (typeof MEASURES)[number];

export const PROFILE_IDS = ["spark", "anvil", "shade"] as const;
export type ProfileId = (typeof PROFILE_IDS)[number];

export const STATUSES = ["susceptible", "incubating", "silent", "symptomatic", "hospital", "recovered", "dead"] as const;
export type StatusName = (typeof STATUSES)[number];
/** Numbers instead of names, so that a town fits in typed arrays. "Silent" is infectious without symptoms. */
export const STATUS = { susceptible: 0, incubating: 1, silent: 2, symptomatic: 3, hospital: 4, recovered: 5, dead: 6 } as const;

export interface Place {
  id: string;
  kind: PlaceKind;
  /** Index of the block on the town grid. */
  block: number;
}

export interface TownSettings {
  /** Shapes households and who goes where. Separate from the seed of the outbreak. */
  seed: number;
  population: number;
  /** Shares of the population. The rest are adults. */
  children: number;
  seniors: number;
  householdSize: number;
  places: Place[];
}

export interface DiseaseSettings {
  profile: ProfileId;
  /** People one case infects on average when nobody is immune and nothing is done. */
  r0: number;
  /** Share of cases that never get symptoms. */
  silentShare: number;
  /** People infected on day 0. */
  firstCases: number;
}

export type StartRule =
  | { kind: "day"; day: number }
  /** Starts when this many cases were reported in the last seven days. */
  | { kind: "cases"; count: number };

export interface PlanEntry {
  measure: Measure;
  /** From 1 to 3 for measures that come in sizes, 1 for the others. */
  level: number;
  start: StartRule;
  /** Days it stays on, or null for until the end. */
  duration: number | null;
}

export type PlanId = "A" | "B";

export interface Scenario {
  version: 1;
  name: string;
  nameKey?: string;
  seed: number;
  town: TownSettings;
  disease: DiseaseSettings;
  /** Ceilings for money and for the burden on society. */
  budget: number;
  tolerance: number;
  plans: Record<PlanId, PlanEntry[]>;
}

/** A decision of the player. It takes effect on the morning after `day`. Level 0 turns the measure off. */
export interface Intervention {
  day: number;
  measure: Measure;
  level: number;
}

export type StopReason = "ended" | "player" | "money" | "social";

export type LogEntry =
  | { day: number; kind: "start"; measure: Measure; level: number; by: "plan" | "player" }
  | { day: number; kind: "stop"; measure: Measure; by: StopReason };

/** What happened on one day. Index 0 is the day before the first step. */
export interface DayStats {
  infected: number;
  reported: number;
  /** People with symptoms, infectious or about to be: everybody who is ill now. */
  active: number;
  hospital: number;
  /** Need a bed and have none. */
  waiting: number;
  beds: number;
  deaths: number;
  /** Tests that are in the queue or in the laboratory. */
  pending: number;
  money: number;
  social: number;
  /** Level of each measure, in the order of MEASURES. */
  levels: number[];
}

export interface QueuedTest {
  /** Index of the person, or -1 for somebody with another illness. */
  person: number;
  since: number;
}

export interface PendingResult {
  person: number;
  ready: number;
  positive: boolean;
  /** Taken before symptoms, so a negative result says little. */
  early: boolean;
}

/** The whole town on one day. Times are days, NEVER when they do not happen. */
export interface SimState {
  day: number;
  status: Uint8Array;
  counts: number[];
  exposedAt: Int16Array;
  infectiousAt: Int16Array;
  infectiousUntil: Int16Array;
  onsetAt: Int16Array;
  needsBedAt: Int16Array;
  resolvesAt: Int16Array;
  infectivity: Float32Array;
  /** Index of the person who passed it on, or -1. */
  infector: Int16Array;
  layer: Uint8Array;
  daysWithoutBed: Uint8Array;
  reportedAt: Int16Array;
  /** 0 can be tested, 1 in the queue, 2 done, 3 tested in the hospital. */
  testing: Uint8Array;
  isolatedUntil: Int16Array;
  vaccinatedAt: Int16Array;
  vaccineNext: number;
  tests: QueuedTest[];
  results: PendingResult[];
  traces: { person: number; since: number }[];
  levels: number[];
  startedAt: number[];
  /** Level chosen by the player, or -1 while the plan decides. */
  manual: number[];
  /** Measures that ran out of money or patience do not come back. */
  locked: boolean[];
  /** Infections that would have happened without this one measure. */
  blocked: number[];
  log: LogEntry[];
  days: DayStats[];
  /** Extra beds and the day each order is ready. */
  bedOrders: { beds: number; ready: number }[];
  money: number;
  social: number;
}

export const NEVER = 32000;

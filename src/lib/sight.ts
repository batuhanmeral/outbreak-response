import { bedsOf, type Model } from "@/engine/simulation";
import { NEVER, STATUS, type SimState } from "@/engine/types";

/** How a person is drawn. The authorities know only "unknown" and what was reported. */
export type Mark = "unknown" | "case" | "oldCase" | "incubating" | "silent" | "symptomatic" | "hospital" | "recovered" | "dead";

const TRUE_MARKS: Mark[] = ["unknown", "incubating", "silent", "symptomatic", "hospital", "recovered", "dead"];

/** Days for which a reported case counts as current. */
const CURRENT = 10;

export const isKnown = (state: SimState, person: number) => state.reportedAt[person]! <= state.day && state.reportedAt[person] !== NEVER;

/**
 * The only place that decides what the authorities can see. Everything on the
 * outbreak screen goes through here or through `bulletin`.
 */
export function markOf(state: SimState, person: number, official: boolean): Mark {
  const status = state.status[person]!;
  if (!official) return TRUE_MARKS[status]!;
  if (!isKnown(state, person)) return "unknown";
  if (status === STATUS.hospital) return "hospital";
  if (status === STATUS.dead) return "dead";
  return state.day - state.reportedAt[person]! < CURRENT ? "case" : "oldCase";
}

export interface Bulletin {
  reportedToday: number;
  reportedTotal: number;
  lastWeek: number;
  pending: number;
  hospital: number;
  beds: number;
  deaths: number;
  /** Only with a full view. */
  truth: { infected: number; ill: number; waiting: number } | null;
}

export function bulletin(model: Model, state: SimState, official: boolean): Bulletin {
  const today = state.days.at(-1)!;
  let [hospital, deaths] = [today.hospital, today.deaths];
  if (official) {
    [hospital, deaths] = [0, 0];
    state.status.forEach((status, p) => {
      if (!isKnown(state, p)) return;
      if (status === STATUS.hospital) hospital++;
      if (status === STATUS.dead) deaths++;
    });
  }
  return {
    reportedToday: today.reported,
    reportedTotal: state.days.reduce((sum, d) => sum + d.reported, 0),
    lastWeek: state.days.slice(-7).reduce((sum, d) => sum + d.reported, 0),
    pending: today.pending,
    hospital,
    beds: bedsOf(model, state),
    deaths,
    truth: official ? null : { infected: state.status.length - state.counts[STATUS.susceptible]!, ill: today.active, waiting: today.waiting },
  };
}

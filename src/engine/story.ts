import type { Town } from "./town";
import { LAYERS, NEVER, STATUS, type Layer, type LogEntry, type SimState } from "./types";

/** Everyone a person infected. */
export function childrenOf(state: SimState): Map<number, number[]> {
  const children = new Map<number, number[]>();
  state.infector.forEach((by, person) => {
    if (by < 0 || state.exposedAt[person] === NEVER) return;
    const list = children.get(by);
    if (list) list.push(person);
    else children.set(by, [person]);
  });
  return children;
}

/** People in the order of infection, from a first case to `person`. */
export function chainTo(state: SimState, person: number): number[] {
  const chain = [person];
  while (state.infector[chain[0]!]! >= 0) chain.unshift(state.infector[chain[0]!]!);
  return chain;
}

export interface Link {
  person: number;
  day: number;
  layer: Layer;
  infected: number;
  /** Ever had symptoms, and the day the case was reported, if it was. */
  silent: boolean;
  reportedAt: number | null;
}

export function linkOf(state: SimState, person: number, children = childrenOf(state)): Link {
  const reported = state.reportedAt[person]!;
  return {
    person,
    day: state.exposedAt[person]!,
    layer: LAYERS[state.layer[person]!]!,
    infected: children.get(person)?.length ?? 0,
    silent: state.onsetAt[person] === NEVER,
    reportedAt: reported === NEVER ? null : reported,
  };
}

export interface Chains {
  total: number;
  /** Infections by the place where they happened. First cases are not counted. */
  layers: Record<Layer, number>;
  /** The people who infected most, in order. */
  spreaders: Link[];
  /** Share of the infections caused by the most infectious tenth of all cases. */
  topTenth: number;
  /** Share of cases that infected nobody. */
  deadEnds: number;
  /** One of the longest chains, first case first. */
  longest: Link[];
  /** Share of infections passed on by somebody who had no symptoms at that moment. */
  unseen: number;
}

export function chains(state: SimState): Chains {
  const children = childrenOf(state);
  const cases = [...state.exposedAt.keys()].filter((p) => state.exposedAt[p] !== NEVER);
  const passed = cases.filter((p) => state.infector[p]! >= 0);
  const layers = Object.fromEntries(LAYERS.map((l) => [l, 0])) as Record<Layer, number>;
  for (const p of passed) layers[LAYERS[state.layer[p]!]!]++;

  const counts = cases.map((p) => children.get(p)?.length ?? 0).sort((a, b) => b - a);
  const top = counts.slice(0, Math.ceil(counts.length / 10)).reduce((a, b) => a + b, 0);
  const share = (n: number, of: number) => (of === 0 ? 0 : n / of);

  const depth = new Map<number, number>();
  let last = cases[0];
  // Parents are always infected before their children.
  for (const p of cases.toSorted((a, b) => state.exposedAt[a]! - state.exposedAt[b]! || a - b)) {
    depth.set(p, (depth.get(state.infector[p]!) ?? 0) + 1);
    if (last === undefined || depth.get(p)! > depth.get(last)!) last = p;
  }
  const link = (p: number) => linkOf(state, p, children);
  return {
    total: cases.length,
    layers,
    spreaders: cases
      .filter((p) => (children.get(p)?.length ?? 0) > 1)
      .sort((a, b) => children.get(b)!.length - children.get(a)!.length || a - b)
      .slice(0, 5)
      .map(link),
    topTenth: share(top, passed.length),
    deadEnds: share(counts.filter((c) => c === 0).length, counts.length),
    longest: last === undefined ? [] : chainTo(state, last).map(link),
    unseen: share(passed.filter((p) => state.exposedAt[p]! < state.onsetAt[state.infector[p]!]!).length, passed.length),
  };
}

export type TurningPoint =
  | { day: number; kind: "firstReport"; infected: number }
  | { day: number; kind: "spreader"; person: number; infected: number }
  | { day: number; kind: "peak"; perDay: number }
  | { day: number; kind: "hospitalFull"; waiting: number }
  | { day: number; kind: "bedsFree" }
  | { day: number; kind: "firstDeath" }
  | { day: number; kind: "lastInfection"; total: number }
  | ({ kind: "measure" } & { day: number; entry: LogEntry });

/** Mean of the week around each day, so that one loud day does not count as a peak. */
export function smooth(values: readonly number[], reach = 3): number[] {
  return values.map((_, i) => {
    const part = values.slice(Math.max(0, i - reach), i + reach + 1);
    return part.reduce((a, b) => a + b, 0) / part.length;
  });
}

export function turningPoints(state: SimState): TurningPoint[] {
  const { days } = state;
  const points: TurningPoint[] = [];
  const total = (until: number) => days.slice(0, until + 1).reduce((sum, d) => sum + d.infected, 0);
  const first = (test: (d: SimState["days"][number]) => boolean) => days.findIndex(test);

  const report = first((d) => d.reported > 0);
  if (report >= 0) points.push({ day: report, kind: "firstReport", infected: total(report) });

  const [spreader] = chains(state).spreaders;
  if (spreader && spreader.infected >= 5) {
    const day = state.infectiousAt[spreader.person]!;
    points.push({ day, kind: "spreader", person: spreader.person, infected: spreader.infected });
  }
  const last = days.findLastIndex((d) => d.infected > 0);
  if (last > 0) {
    const curve = smooth(days.map((d, i) => (i === 0 ? 0 : d.infected)));
    const peak = curve.indexOf(Math.max(...curve));
    points.push({ day: peak, kind: "peak", perDay: curve[peak]! });
    const over = state.counts[STATUS.incubating]! + state.counts[STATUS.silent]! + state.counts[STATUS.symptomatic]! === 0;
    if (over) points.push({ day: last, kind: "lastInfection", total: total(last) });
  }
  const full = first((d) => d.waiting > 0);
  if (full >= 0) {
    points.push({ day: full, kind: "hospitalFull", waiting: Math.max(...days.map((d) => d.waiting)) });
    const free = days.findLastIndex((d) => d.waiting > 0) + 1;
    if (free < days.length) points.push({ day: free, kind: "bedsFree" });
  }
  const death = first((d) => d.deaths > 0);
  if (death >= 0) points.push({ day: death, kind: "firstDeath" });
  for (const entry of state.log) points.push({ day: entry.day, kind: "measure", entry });
  return points.sort((a, b) => a.day - b.day);
}

/** What a person is to others, for the text about a chain. */
export function roleOf(town: Town, person: number): "child" | "pupil" | "worker" | "adult" | "senior" {
  const age = town.age[person]!;
  if (age === 0) return town.daily[person] === 1 ? "pupil" : "child";
  if (age === 2) return "senior";
  return town.daily[person]! > 0 ? "worker" : "adult";
}

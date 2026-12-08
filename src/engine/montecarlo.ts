import { deriveSeed } from "./rng";
import { createModel, planOf, runToEnd, totalInfected, type Model } from "./simulation";
import { buildTown } from "./town";
import type { Intervention, Measure, PlanEntry, PlanId, Scenario, SimState } from "./types";

/** A question of the form "what if this measure were not there, or had come earlier?". */
export type Variant = { kind: "asPlanned" } | { kind: "without"; measure: Measure } | { kind: "earlier"; measure: Measure; days: number };

export const AS_PLANNED: Variant = { kind: "asPlanned" };

export interface Course {
  plan: PlanEntry[];
  interventions: readonly Intervention[];
}

/** One outbreak in numbers. */
export interface Row {
  index: number;
  infected: number;
  reported: number;
  deaths: number;
  peakHospital: number;
  /** Days on which somebody needed a bed and had none. */
  crowdedDays: number;
  money: number;
  social: number;
  /** People in hospital on each day. */
  hospital: number[];
}

export const METRICS = ["infected", "deaths", "peakHospital", "crowdedDays", "money", "social"] as const;
export type Metric = (typeof METRICS)[number];

/** Run -1 is the outbreak the player sees. The others are numbered from 0. */
export const seedOf = (seed: number, index: number) => (index < 0 ? seed : deriveSeed(seed, index));

/** When a measure first started in a run, and who started it. */
export function firstStart(state: SimState, measure: Measure) {
  return state.log.find((e) => e.kind === "start" && e.measure === measure) as Extract<SimState["log"][number], { kind: "start" }> | undefined;
}

/** Rewrites a course so that one measure starts earlier than it did in `before`. Null when it never started. */
export function startEarlier({ plan, interventions }: Course, before: SimState, measure: Measure, days: number): Course | null {
  const started = firstStart(before, measure);
  if (!started) return null;
  if (started.by === "plan") {
    const start = { kind: "day", day: Math.max(1, started.day - days) } as const;
    return { plan: plan.map((e) => (e.measure === measure ? { ...e, start } : e)), interventions };
  }
  // A decision taken on one day works from the next morning.
  const at = interventions.findIndex((i) => i.measure === measure && i.level > 0 && i.day === started.day - 1);
  const decision = interventions[at];
  if (!decision) return null;
  const moved = { ...decision, day: Math.max(0, decision.day - days) };
  // An earlier "off" between the two days would end the measure again.
  const others = interventions.filter((i, n) => n !== at && !(i.measure === measure && i.day >= moved.day && i.day <= decision.day));
  return { plan, interventions: [...others, moved].toSorted((a, b) => a.day - b.day) };
}

export function runVariant(model: Model, course: Course, seed: number, variant: Variant): SimState {
  const run = ({ plan, interventions }: Course) => runToEnd({ ...model, plan }, seed, interventions);
  switch (variant.kind) {
    case "asPlanned":
      return run(course);
    case "without":
      return run({
        plan: course.plan.filter((e) => e.measure !== variant.measure),
        interventions: course.interventions.filter((i) => i.measure !== variant.measure),
      });
    case "earlier": {
      const before = run(course);
      const earlier = startEarlier(course, before, variant.measure, variant.days);
      return earlier ? run(earlier) : before;
    }
  }
}

export function toRow(state: SimState, index: number): Row {
  return {
    index,
    infected: totalInfected(state),
    reported: state.days.reduce((sum, d) => sum + d.reported, 0),
    deaths: state.days.at(-1)!.deaths,
    peakHospital: Math.max(...state.days.map((d) => d.hospital + d.waiting)),
    crowdedDays: state.days.filter((d) => d.waiting > 0).length,
    money: Math.round(state.money),
    social: Math.round(state.social),
    hospital: state.days.map((d) => d.hospital + d.waiting),
  };
}

/** Building a town takes as long as a few runs, so the last one is kept. */
let kept: { key: string; town: ReturnType<typeof buildTown> } | null = null;
function townOf(scenario: Scenario) {
  const key = JSON.stringify(scenario.town);
  if (kept?.key !== key) kept = { key, town: buildTown(scenario.town) };
  return kept.town;
}

export interface BatchJob {
  scenario: Scenario;
  plan: PlanEntry[];
  interventions: readonly Intervention[];
  variant: Variant;
  start: number;
  count: number;
}

/** Runs [start, start + count). The result depends only on the arguments. */
export function runBatch({ scenario, plan, interventions, variant, start, count }: BatchJob): Row[] {
  const model = createModel(scenario, plan, townOf(scenario));
  return Array.from({ length: count }, (_, i) =>
    toRow(runVariant(model, { plan, interventions }, seedOf(scenario.seed, start + i), variant), start + i),
  );
}

export const jobFor = (scenario: Scenario, plan: PlanId | PlanEntry[], start: number, count: number): BatchJob => ({
  scenario,
  plan: planOf(scenario, plan),
  interventions: [],
  variant: AS_PLANNED,
  start,
  count,
});

/** Batches arrive in any order. Rows go back in the order of their seeds, so runs can be paired. */
export const mergeRows = (rows: Row[]) => rows.toSorted((a, b) => a.index - b.index);

/** Value below which a share `p` of the sorted values lies. */
export function quantile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const at = (sorted.length - 1) * p;
  const low = Math.floor(at);
  return sorted[low]! + (sorted[Math.min(low + 1, sorted.length - 1)]! - sorted[low]!) * (at - low);
}

/** Middle value with the range that holds half and 90% of the runs. */
export interface Spread {
  low: number;
  q1: number;
  median: number;
  q3: number;
  high: number;
  mean: number;
}

export function spreadOf(values: readonly number[]): Spread {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (p: number) => quantile(sorted, p);
  const mean = sorted.length === 0 ? 0 : sorted.reduce((a, b) => a + b, 0) / sorted.length;
  return { low: at(0.05), q1: at(0.25), median: at(0.5), q3: at(0.75), high: at(0.95), mean };
}

/** 95% interval of a share, by Wilson. */
export function wilson(hits: number, n: number): [number, number] {
  if (n === 0) return [0, 1];
  const z = 1.96;
  const p = hits / n;
  const d = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}

/** 95% interval of the average difference between paired runs. */
export function meanDifference(a: readonly Row[], b: readonly Row[], metric: Metric): { mean: number; low: number; high: number } {
  const n = Math.min(a.length, b.length);
  if (n === 0) return { mean: 0, low: 0, high: 0 };
  const diffs = Array.from({ length: n }, (_, i) => a[i]![metric] - b[i]![metric]);
  const mean = diffs.reduce((x, y) => x + y, 0) / n;
  const variance = n < 2 ? 0 : diffs.reduce((sum, d) => sum + (d - mean) ** 2, 0) / (n - 1);
  const half = 1.96 * Math.sqrt(variance / n);
  return { mean, low: mean - half, high: mean + half };
}

/** In how many of the shared outbreaks the first plan did better, the same or worse. */
export function duel(a: readonly Row[], b: readonly Row[], metric: Metric): { better: number; same: number; worse: number } {
  const result = { better: 0, same: 0, worse: 0 };
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const d = a[i]![metric] - b[i]![metric];
    if (d < 0) result.better++;
    else if (d > 0) result.worse++;
    else result.same++;
  }
  return result;
}

/** Spread of the hospital occupancy on each day. */
export function occupancy(rows: readonly Row[]): Spread[] {
  const days = rows[0]?.hospital.length ?? 0;
  return Array.from({ length: days }, (_, d) => spreadOf(rows.map((r) => r.hospital[d]!)));
}

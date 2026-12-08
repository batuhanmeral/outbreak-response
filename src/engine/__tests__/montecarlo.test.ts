import { describe, expect, it } from "vitest";
import { HORIZON } from "../catalog";
import { duel, firstStart, jobFor, meanDifference, mergeRows, occupancy, quantile, runBatch, runVariant, startEarlier, wilson, METRICS } from "../montecarlo";
import { buildPreset, PRESET_IDS } from "../presets";
import { createModel, runToEnd, totalInfected } from "../simulation";
import { chains, turningPoints } from "../story";
import type { Intervention } from "../types";

const riverside = buildPreset("riverside");

describe("many runs", () => {
  it("do not depend on how they are split", () => {
    const whole = runBatch(jobFor(riverside, "A", 0, 9));
    const parts = [runBatch(jobFor(riverside, "A", 5, 4)), runBatch(jobFor(riverside, "A", 0, 5))];
    expect(mergeRows(parts.flat())).toEqual(whole);
  });

  it("start with the outbreak on screen at index -1", () => {
    const [row] = runBatch(jobFor(riverside, "A", -1, 1));
    expect(row!.infected).toBe(totalInfected(runToEnd(createModel(riverside, "A"), riverside.seed)));
  });

  it("pair the same outbreaks", () => {
    const rows = runBatch(jobFor(riverside, "A", 0, 12));
    for (const metric of METRICS) {
      expect(meanDifference(rows, rows, metric)).toEqual({ mean: 0, low: 0, high: 0 });
      expect(duel(rows, rows, metric)).toEqual({ better: 0, same: 12, worse: 0 });
    }
    expect(occupancy(rows)).toHaveLength(HORIZON + 1);
  });

  it.each(PRESET_IDS.flatMap((id) => (["A", "B"] as const).map((plan) => [id, plan] as const)))(
    "do better than doing nothing in %s with plan %s",
    (id, plan) => {
      const scenario = buildPreset(id);
      const [nothing, planned] = [runBatch(jobFor(scenario, [], 0, 24)), runBatch(jobFor(scenario, plan, 0, 24))];
      expect(meanDifference(planned, nothing, "infected").mean).toBeLessThan(0);
    },
    20_000,
  );
});

describe("what if", () => {
  const course = { plan: riverside.plans.B, interventions: [] };
  const model = createModel(riverside, "B");
  const before = runVariant(model, course, 11, { kind: "asPlanned" });

  it("a measure were missing", () => {
    const without = runVariant(model, course, 11, { kind: "without", measure: "isolate" });
    expect(firstStart(without, "isolate")).toBeUndefined();
    expect(firstStart(before, "isolate")).toBeDefined();
  });

  it("a planned measure had come a week earlier", () => {
    const late = { plan: [{ measure: "mask", level: 1, start: { kind: "cases", count: 5 }, duration: null } as const, ...riverside.plans.B], interventions: [] };
    const first = runVariant(model, late, 11, { kind: "asPlanned" });
    const earlier = runVariant(model, late, 11, { kind: "earlier", measure: "mask", days: 7 });
    expect(firstStart(earlier, "mask")!.day).toBe(firstStart(first, "mask")!.day - 7);
  });

  it("a decision of the player had come a week earlier", () => {
    const interventions: Intervention[] = [{ day: 20, measure: "mask", level: 1 }, { day: 40, measure: "mask", level: 0 }];
    const earlier = runVariant(model, { ...course, interventions }, 11, { kind: "earlier", measure: "mask", days: 7 });
    expect(earlier.log.filter((e) => e.measure === "mask").map((e) => e.day)).toEqual([14, 41]);
  });

  it("a decision had come before an earlier one that kept the measure off", () => {
    const interventions: Intervention[] = [{ day: 15, measure: "mask", level: 0 }, { day: 20, measure: "mask", level: 1 }];
    const earlier = runVariant(model, { ...course, interventions }, 11, { kind: "earlier", measure: "mask", days: 7 });
    expect(firstStart(earlier, "mask")!.day).toBe(14);
    expect(earlier.log.some((e) => e.measure === "mask" && e.kind === "stop" && e.by === "player")).toBe(false);
  });

  it("a measure that never started had come earlier: nothing changes", () => {
    expect(startEarlier(course, before, "mask", 7)).toBeNull();
    expect(runVariant(model, course, 11, { kind: "earlier", measure: "mask", days: 7 })).toEqual(before);
  });
});

describe("the story of a run", () => {
  const state = runToEnd(createModel(riverside, "A"), 11);

  it("accounts for every case", () => {
    const c = chains(state);
    expect(c.total).toBe(totalInfected(state));
    expect(Object.values(c.layers).reduce((a, b) => a + b, 0)).toBe(c.total - riverside.disease.firstCases);
    expect(c.longest[0]!.day).toBe(0);
    c.longest.slice(1).forEach((link, i) => expect(state.infector[link.person]).toBe(c.longest[i]!.person));
  });

  it("lists turning points in order", () => {
    const points = turningPoints(state);
    expect(points.map((p) => p.day)).toEqual(points.map((p) => p.day).toSorted((a, b) => a - b));
    expect(points.map((p) => p.kind)).toEqual(expect.arrayContaining(["firstReport", "peak", "measure"]));
  });
});

describe("statistics", () => {
  it("finds quantiles between values", () => {
    expect(quantile([0, 10], 0.25)).toBe(2.5);
    expect(quantile([], 0.5)).toBe(0);
  });

  it("gives an interval around a share", () => {
    const [low, high] = wilson(50, 100);
    expect(low).toBeCloseTo(0.404, 2);
    expect(high).toBeCloseTo(0.596, 2);
  });
});

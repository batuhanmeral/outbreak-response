import { describe, expect, it } from "vitest";
import { buildPreset } from "@/engine/presets";
import { cloneState, createModel, startSimulation, step } from "@/engine/simulation";
import { NEVER, STATUS } from "@/engine/types";
import { layoutOf, LAND, nearestBlock, neighbor, inBlock } from "./town-map";
import { bulletin, markOf } from "./sight";

const scenario = buildPreset("highland");
const model = createModel(scenario, "B");
const state = startSimulation(model, 21);
for (let i = 0; i < 70; i++) step(model, state, 21);

describe("the view of the authorities", () => {
  it("does not depend on anything that was not reported", () => {
    const changed = cloneState(state);
    let hidden = 0;
    for (let p = 0; p < changed.status.length; p++) {
      if (changed.reportedAt[p] !== NEVER) continue;
      if (changed.status[p] !== STATUS.susceptible) hidden++;
      changed.status[p] = p % 7;
      changed.exposedAt[p] = p % 50;
      changed.infector[p] = 0;
    }
    expect(hidden).toBeGreaterThan(10);
    changed.counts = [1, 2, 3, 4, 5, 6, 7];
    changed.days = changed.days.map((d) => ({ ...d, infected: 99, active: 99, hospital: 99, waiting: 99, deaths: 99 }));
    for (let p = 0; p < state.status.length; p++) expect(markOf(changed, p, true)).toBe(markOf(state, p, true));
    expect(bulletin(model, changed, true)).toEqual(bulletin(model, state, true));
    expect(bulletin(model, state, true).truth).toBeNull();
  });

  it("shows the states of all people when it is off", () => {
    const day = startSimulation(model, 21);
    const seen = new Set<string>();
    for (let i = 0; i < 70; i++) {
      step(model, day, 21);
      for (let p = 0; p < day.status.length; p++) seen.add(markOf(day, p, false));
    }
    expect([...seen]).toEqual(expect.arrayContaining(["unknown", "incubating", "symptomatic", "recovered"]));
    expect(bulletin(model, state, false).truth!.infected).toBeGreaterThan(bulletin(model, state, true).reportedTotal);
  });
});

describe("the map", () => {
  it("gives every person a place of their own", () => {
    const { at, spacing } = layoutOf(model.town);
    expect(spacing).toBeGreaterThan(3);
    const places = new Set(Array.from({ length: model.town.size }, (_, p) => `${at[p * 2]!.toFixed(1)},${at[p * 2 + 1]!.toFixed(1)}`));
    expect(places.size).toBe(model.town.size);
  });

  it("finds blocks by position and by direction", () => {
    for (const block of LAND) expect(nearestBlock(...inBlock(block, 0.5, 0.5))).toBe(block);
    const { places } = scenario.town;
    const next = neighbor(places, places[0]!.block, -1, 0)!;
    expect(places.some((p) => p.block === next)).toBe(false);
    expect(neighbor(places, 0, -1, 0)).toBeNull();
  });
});

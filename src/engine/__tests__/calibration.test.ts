import { describe, expect, it } from "vitest";
import { PROFILES } from "../catalog";
import { buildPreset, diseaseDefaults } from "../presets";
import { deriveSeed } from "../rng";
import { createModel, startSimulation, step } from "../simulation";
import { NEVER, PROFILE_IDS } from "../types";

/** Puts one case in the town and counts whom that person infects. */
describe.each(PROFILE_IDS)("%s", (id) => {
  const scenario = { ...buildPreset("riverside"), disease: { ...diseaseDefaults(id), firstCases: 1 } };
  const model = createModel(scenario, []);
  const runs = id === "spark" ? 3000 : 9000;
  let infected = 0;
  let gaps = 0;
  let pairs = 0;
  for (let i = 0; i < runs; i++) {
    const seed = deriveSeed(4242, i);
    const state = startSimulation(model, seed);
    const first = state.status.findIndex((s) => s > 0);
    while (state.day < state.infectiousUntil[first]!) step(model, state, seed);
    state.infector.forEach((by, p) => {
      if (by !== first) return;
      infected++;
      if (state.onsetAt[p] === NEVER || state.onsetAt[first] === NEVER) return;
      gaps += state.onsetAt[p]! - state.onsetAt[first]!;
      pairs++;
    });
  }

  it("infects as many people as its R0 says", () => {
    expect(Math.abs(infected / runs / PROFILES[id].r0.value - 1)).toBeLessThan(0.1);
  });

  it("has a serial interval inside the published range", () => {
    const { value, range, source } = PROFILES[id].serialInterval;
    const [low, high] = source ? range : [value - 0.5, value + 0.5];
    expect(gaps / pairs).toBeGreaterThan(low - 0.3);
    expect(gaps / pairs).toBeLessThan(high + 0.3);
  });
});

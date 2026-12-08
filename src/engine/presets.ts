import { PROFILES } from "./catalog";
import { blockAt } from "./town";
import type { DiseaseSettings, Place, PlaceKind, PlanEntry, ProfileId, Scenario, StartRule } from "./types";

export const PRESET_IDS = ["riverside", "highland", "junction"] as const;
export type PresetId = (typeof PRESET_IDS)[number];

const place = (kind: PlaceKind, column: number, row: number): Place => ({ id: `${kind}-${column}-${row}`, kind, block: blockAt(column, row) });
const day = (n: number): StartRule => ({ kind: "day", day: n });
const cases = (count: number): StartRule => ({ kind: "cases", count });
const entry = (measure: PlanEntry["measure"], start: StartRule, level = 1, duration: number | null = null): PlanEntry => ({ measure, level, start, duration });

export function diseaseDefaults(profile: ProfileId, firstCases = 6): DiseaseSettings {
  const p = PROFILES[profile];
  return { profile, r0: p.r0.value, silentShare: p.silentShare.value, firstCases };
}

const PRESETS: Record<PresetId, Omit<Scenario, "version" | "name" | "nameKey">> = {
  riverside: {
    seed: 11,
    town: {
      seed: 7,
      population: 1500,
      children: 0.21,
      seniors: 0.2,
      householdSize: 2.6,
      places: [
        place("school", 7, 3),
        place("school", 9, 5),
        place("work", 4, 5),
        place("work", 5, 2),
        place("work", 11, 4),
        place("market", 7, 5),
        place("market", 2, 3),
        place("hospital", 10, 2),
      ],
    },
    disease: diseaseDefaults("shade", 8),
    budget: 1300,
    tolerance: 200,
    plans: {
      A: [entry("test", cases(1)), entry("mask", cases(10)), entry("closeSchools", cases(20), 1, 28), entry("closeWork", cases(40), 1, 14)],
      B: [entry("test", day(1), 2), entry("isolate", day(1)), entry("trace", cases(1), 2)],
    },
  },
  highland: {
    seed: 21,
    town: {
      seed: 3,
      population: 800,
      children: 0.14,
      seniors: 0.36,
      householdSize: 2.1,
      places: [place("school", 8, 2), place("work", 5, 5), place("work", 10, 4), place("market", 7, 4), place("hospital", 9, 5)],
    },
    disease: diseaseDefaults("anvil", 5),
    budget: 1000,
    tolerance: 180,
    plans: {
      A: [entry("beds", cases(3), 2), entry("mask", day(1)), entry("closeWork", cases(10), 1, 28)],
      B: [entry("isolate", cases(1)), entry("trace", cases(1), 3), entry("test", cases(1), 2)],
    },
  },
  junction: {
    seed: 31,
    town: {
      seed: 5,
      population: 3000,
      children: 0.27,
      seniors: 0.12,
      householdSize: 3.3,
      places: [
        place("school", 6, 2),
        place("school", 9, 3),
        place("school", 8, 6),
        place("school", 2, 2),
        place("work", 5, 4),
        place("work", 11, 2),
        place("work", 11, 6),
        place("work", 13, 4),
        place("market", 7, 4),
        place("market", 10, 5),
        place("market", 1, 4),
        place("hospital", 8, 4),
      ],
    },
    disease: diseaseDefaults("spark", 10),
    budget: 2600,
    tolerance: 200,
    plans: {
      A: [entry("vaccine", day(1), 2), entry("mask", day(1), 1, 90)],
      B: [entry("test", day(1)), entry("closeSchools", cases(15), 1, 35), entry("isolate", day(1), 1, 90)],
    },
  },
};

export const buildPreset = (id: PresetId): Scenario => ({ version: 1, name: "", nameKey: id, ...structuredClone(PRESETS[id]) });

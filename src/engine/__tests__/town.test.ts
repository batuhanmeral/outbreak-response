import { describe, expect, it } from "vitest";
import { buildPreset, PRESET_IDS } from "../presets";
import { LIMITS } from "../scenario";
import { buildTown, isFree, isLand } from "../town";
import type { TownSettings } from "../types";

const base = buildPreset("riverside").town;
const { population, children, seniors, householdSize } = LIMITS;
const extremes: Partial<TownSettings>[] = [
  {},
  { places: [] },
  { population: population.min, children: children.max, seniors: seniors.max, householdSize: householdSize.max },
  { population: population.max, children: children.max, seniors: seniors.max, householdSize: householdSize.min },
  { population: population.max, children: children.min, seniors: seniors.min, householdSize: householdSize.max },
  { children: children.max, seniors: seniors.min, householdSize: householdSize.min },
];

describe("a town", () => {
  it.each(extremes)("houses everybody once with %o", (change) => {
    const settings = { ...base, ...change };
    const town = buildTown(settings);
    const housed = town.households.flatMap((h) => [...h]).sort((a, b) => a - b);
    expect(housed).toEqual([...town.everyone]);
    expect(town.everyone).toHaveLength(settings.population);
    const count = (age: number) => town.age.filter((a) => a === age).length;
    expect(count(0)).toBe(Math.round(settings.population * settings.children));
    expect(count(2)).toBe(Math.round(settings.population * settings.seniors));
    // Nobody grows up alone.
    for (const h of town.households) expect(h.some((p) => town.age[p] !== 0)).toBe(true);
    for (const b of town.homeBlock) expect(isFree(settings.places, b)).toBe(true);
  });

  it("is the same for the same settings", () => {
    expect(buildTown(base)).toEqual(buildTown(base));
  });

  it("sends children to school, and nobody when there is none", () => {
    const town = buildTown(base);
    town.age.forEach((age, p) => age === 0 && expect(town.daily[p]).toBe(1));
    expect(buildTown({ ...base, places: [] }).daily.some((d) => d > 0)).toBe(false);
  });

  it("has presets with every place on free land", () => {
    for (const id of PRESET_IDS) {
      const { places } = buildPreset(id).town;
      expect(places.every((p) => isLand(p.block))).toBe(true);
      expect(new Set(places.map((p) => p.block)).size).toBe(places.length);
    }
  });
});

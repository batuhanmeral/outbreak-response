import { describe, expect, it } from "vitest";
import { decodeDocument, encodeDocument, MAX_JSON_BYTES } from "../codec";
import { buildPreset, PRESET_IDS } from "../presets";
import { DocumentError, parseDocument, serializeDocument, type SharedDocument } from "../scenario";
import { blockAt } from "../town";
import type { Scenario } from "../types";

const doc = (change: (s: Scenario) => void = () => {}): SharedDocument => {
  const scenario = buildPreset("riverside");
  change(scenario);
  return { scenario, exercise: { plan: "B", seed: 9, interventions: [{ day: 4, measure: "test", level: 3 }] } };
};
const reasonOf = (json: string) => {
  try {
    parseDocument(json);
  } catch (error) {
    return error instanceof DocumentError ? error.reason : error;
  }
  return null;
};

describe("documents", () => {
  it.each(PRESET_IDS)("carry %s through a link and a file unchanged", async (id) => {
    const original = { ...doc(), scenario: buildPreset(id) };
    expect(await decodeDocument(await encodeDocument(original))).toEqual(original);
    expect(parseDocument(serializeDocument(original, true))).toEqual(original);
  });

  it.each<[string, (s: Scenario) => void]>([
    ["too many people", (s) => (s.town.population = 100_000)],
    ["a place in the river", (s) => (s.town.places[0]!.block = blockAt(3, 0))],
    ["two places on one block", (s) => (s.town.places[1]!.block = s.town.places[0]!.block)],
    ["an R0 outside the published range", (s) => (s.disease.r0 = 9)],
    ["a measure listed twice", (s) => s.plans.A.push(s.plans.A[0]!)],
    ["a level that does not exist", (s) => (s.plans.B.find((e) => e.measure === "isolate")!.level = 2)],
    ["not a number", (s) => (s.budget = Number.NaN)],
  ])("are refused with %s", (_, change) => {
    expect(reasonOf(serializeDocument(doc(change)))).toBe("schema");
  });

  it("are refused when broken or too large", async () => {
    expect(reasonOf("{")).toBe("syntax");
    await expect(decodeDocument("!!!")).rejects.toMatchObject({ reason: "syntax" });
    const huge = await encodeDocument({ scenario: { ...buildPreset("riverside"), name: "a".repeat(MAX_JSON_BYTES + 1) } });
    await expect(decodeDocument(huge)).rejects.toMatchObject({ reason: "size" });
  });
});

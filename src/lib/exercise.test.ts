import { describe, expect, it } from "vitest";
import { buildPreset } from "@/engine/presets";
import { runToEnd } from "@/engine/simulation";
import { currentFrame, isCurrent, moveTo, respond, startRecording } from "./exercise";

const scenario = buildPreset("riverside");
const start = () => startRecording(scenario, { plan: "A", seed: 11, interventions: [] });

describe("recording", () => {
  it("rewinds to the same day", () => {
    const later = moveTo(start(), 60);
    const again = moveTo(moveTo(later, 5), 60);
    expect(currentFrame(again)).toBe(currentFrame(later));
    expect(currentFrame(moveTo(start(), 60))).toEqual(currentFrame(later));
  });

  it("opens a new branch from the day of a decision", () => {
    const original = moveTo(start(), 90);
    const branch = respond(moveTo(original, 20), { measure: "closeWork", level: 1 })!;
    expect(branch.frames).toHaveLength(21);
    const played = moveTo(branch, 90);
    expect(played.frames.slice(0, 20)).toEqual(original.frames.slice(0, 20));
    expect(currentFrame(played).levels).not.toEqual(currentFrame(original).levels);
    // Playing it again from the list of decisions gives the same outbreak.
    const replay = runToEnd(played.model, 11, played.interventions);
    expect(currentFrame(moveTo(played, 999))).toEqual(replay);
  });

  it("keeps one decision per measure and day, and drops later ones", () => {
    let r = respond(moveTo(start(), 30), { measure: "beds", level: 1 })!;
    r = respond(moveTo(r, 10), { measure: "beds", level: 2 })!;
    r = respond(r, { measure: "beds", level: 0 })!;
    expect(r.interventions).toEqual([{ day: 10, measure: "beds", level: 0 }]);
    expect(currentFrame(moveTo(r, 999))).toEqual(runToEnd(r.model, 11, r.interventions));
    expect(respond(r, { measure: "beds", level: 0 })).toBeNull();
  });

  it("stays valid after a new name but not after a new plan", () => {
    const r = start();
    expect(isCurrent(r, { ...scenario, name: "x" })).toBe(true);
    expect(isCurrent(r, { ...scenario, plans: { ...scenario.plans, B: [] } })).toBe(true);
    expect(isCurrent(r, { ...scenario, plans: { ...scenario.plans, A: [] } })).toBe(false);
  });
});

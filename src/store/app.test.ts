import { beforeEach, describe, expect, it } from "vitest";
import { currentFrame } from "@/lib/exercise";
import { documentOf, useApp } from "./app";

const app = () => useApp.getState();
const day = () => currentFrame(app().recording!).day;

describe("the outbreak on screen", () => {
  beforeEach(() => {
    app().openPreset("riverside");
    app().setView("outbreak");
  });

  it("keeps the earlier course when a day in the past is changed", () => {
    app().seek(60);
    app().seek(20);
    app().decide({ measure: "mask", level: 1 });
    expect(app().branches).toHaveLength(1);
    app().openBranch(0);
    expect(app().recording!.interventions).toEqual([]);
  });

  it("keeps the decisions of an opened document when an early day is changed", () => {
    for (const at of [20, 40]) {
      app().seek(at);
      app().decide({ measure: "mask", level: at === 20 ? 1 : 0 });
    }
    const document = documentOf(app());
    app().openDocument(document);
    expect(day()).toBe(0);
    app().decide({ measure: "beds", level: 1 });
    expect(app().branches[0]!.interventions).toEqual(document.exercise!.interventions);
    expect(app().notice?.key).toBe("branched");
  });

  it("comes back with its branches after a look at the other plan", () => {
    app().seek(60);
    app().seek(20);
    app().decide({ measure: "mask", level: 1 });
    app().setPlan("B");
    expect(app().branches).toEqual([]);
    app().setPlan("A");
    expect(day()).toBe(20);
    expect(app().branches).toHaveLength(1);
  });

  it("asks before the report of each plan", () => {
    app().setPlan("B");
    app().reveal();
    app().setPlan("A");
    expect(app().revealed).toBe(false);
    app().setPlan("B");
    expect(app().revealed).toBe(true);
  });
});

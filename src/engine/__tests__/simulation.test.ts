import { describe, expect, it } from "vitest";
import { EFFECT, HORIZON, HOSPITAL, MEASURE_INFO } from "../catalog";
import { buildPreset, PRESET_IDS } from "../presets";
import { deriveSeed } from "../rng";
import { bedsOf, cloneState, createModel, intervene, isOver, M, runToEnd, startSimulation, step, totalInfected } from "../simulation";
import { NEVER, STATUS, type Intervention, type PlanEntry, type Scenario, type SimState } from "../types";

const riverside = buildPreset("riverside");
const always = (measure: PlanEntry["measure"], level = 1, duration: number | null = null): PlanEntry => ({ measure, level, start: { kind: "day", day: 1 }, duration });
const rich = (change: Partial<Scenario> = {}): Scenario => ({ ...riverside, budget: 6000, tolerance: 1000, ...change });

/** Plays an outbreak and hands over every day. */
function everyDay(scenario: Scenario, plan: PlanEntry[], seed: number, look: (state: SimState) => void): SimState {
  const model = createModel(scenario, plan);
  const state = startSimulation(model, seed);
  look(state);
  while (!isOver(state)) {
    step(model, state, seed);
    look(state);
  }
  return state;
}

const mean = (scenario: Scenario, plan: PlanEntry[], runs: number, of: (state: SimState) => number) => {
  const model = createModel(scenario, plan);
  let sum = 0;
  for (let i = 0; i < runs; i++) sum += of(runToEnd(model, deriveSeed(1, i)));
  return sum / runs;
};

describe("an outbreak", () => {
  it("is the same for the same seed and the same decisions", () => {
    const decisions: Intervention[] = [
      { day: 12, measure: "mask", level: 1 },
      { day: 30, measure: "closeWork", level: 1 },
      { day: 44, measure: "closeWork", level: 0 },
    ];
    const play = (seed: number, list = decisions) => runToEnd(createModel(riverside, "A"), seed, list);
    expect(play(5)).toEqual(play(5));
    expect(play(5).exposedAt).not.toEqual(play(6).exposedAt);
    expect(play(5).days).not.toEqual(play(5, []).days);
  });

  it.each(PRESET_IDS)("keeps the number of people on every day in %s", (id) => {
    const scenario = buildPreset(id);
    everyDay(scenario, scenario.plans.A, 3, (state) => {
      const counted = [0, 0, 0, 0, 0, 0, 0];
      for (const s of state.status) counted[s]!++;
      expect(state.counts).toEqual(counted);
      expect(counted.reduce((a, b) => a + b, 0)).toBe(scenario.town.population);
    });
  });

  it("does not spread when nothing can be passed on", () => {
    for (const id of PRESET_IDS) {
      const preset = buildPreset(id);
      const model = { ...createModel(preset, []), hazard: 0 };
      for (let seed = 0; seed < 5; seed++) expect(totalInfected(runToEnd(model, seed))).toBe(preset.disease.firstCases);
    }
  });

  it("keeps times in order and gives every case a source", () => {
    const state = runToEnd(createModel(riverside, "A"), 11);
    expect(totalInfected(state)).toBeGreaterThan(100);
    let sources = 0;
    for (let p = 0; p < state.status.length; p++) {
      if (state.exposedAt[p] === NEVER) continue;
      expect(state.infectiousAt[p]!).toBeGreaterThan(state.exposedAt[p]!);
      expect(state.infectiousUntil[p]!).toBeGreaterThan(state.infectiousAt[p]!);
      const by = state.infector[p]!;
      if (by < 0) {
        sources++;
        continue;
      }
      expect(state.exposedAt[p]!).toBeGreaterThanOrEqual(state.infectiousAt[by]!);
      expect(state.exposedAt[p]!).toBeLessThan(state.infectiousUntil[by]!);
    }
    expect(sources).toBe(riverside.disease.firstCases);
  });

  it("continues from a copy as if nothing had happened", () => {
    const model = createModel(riverside, "B");
    const original = startSimulation(model, 8);
    for (let i = 0; i < 40; i++) step(model, original, 8);
    const copy = cloneState(original);
    const before = structuredClone(original);
    for (let i = 0; i < 40; i++) step(model, copy, 8);
    expect(original).toEqual(before);
    for (let i = 0; i < 40; i++) step(model, original, 8);
    expect(copy).toEqual(original);
  });

  it("lets few people cause most infections when the profile says so", () => {
    const shares = (["shade", "spark"] as const).map((profile) => {
      const base = buildPreset(profile === "shade" ? "riverside" : "junction");
      const state = runToEnd(createModel(base, []), 2);
      const caused = new Map<number, number>();
      for (const by of state.infector) if (by >= 0) caused.set(by, (caused.get(by) ?? 0) + 1);
      const sorted = [...caused.values()].sort((a, b) => b - a);
      const tenth = Math.ceil(totalInfected(state) / 10);
      return sorted.slice(0, tenth).reduce((a, b) => a + b, 0) / (totalInfected(state) - base.disease.firstCases);
    });
    expect(shares[0]).toBeGreaterThan(0.65);
    expect(shares[1]).toBeLessThan(0.55);
  });
});

describe("measures", () => {
  const cases = (plan: PlanEntry[]) => mean(rich(), plan, 30, totalInfected);
  const nothing = cases([]);

  it.each([
    ["mask", [always("mask")]],
    ["vaccine", [always("vaccine", 3)]],
    ["closeSchools", [always("closeSchools")]],
    ["closeWork", [always("closeWork")]],
    ["isolation with tests", [always("test", 3), always("isolate")]],
  ] as const)("%s lowers the number of cases", (_, plan) => {
    expect(cases([...plan])).toBeLessThan(nothing);
  });

  it("tracing adds to tests and isolation", () => {
    const base = [always("test", 3), always("isolate")];
    expect(cases([...base, always("trace", 3)])).toBeLessThan(cases(base));
  });

  it("tests alone inform but do not stop anything", () => {
    expect(cases([always("test", 3)])).toBe(nothing);
    const known = (plan: PlanEntry[]) => mean(rich(), plan, 10, (s) => s.days.reduce((n, d) => n + d.reported, 0));
    expect(known([always("test", 3)])).toBeGreaterThan(3 * known([]));
  });

  it("extra beds save lives when the hospital overflows", () => {
    const anvil = { ...buildPreset("highland"), budget: 6000, tolerance: 1000 };
    const deaths = (plan: PlanEntry[]) => mean(anvil, plan, 25, (s) => s.counts[STATUS.dead]!);
    expect(deaths([always("beds", 3)])).toBeLessThan(deaths([]));
  });

  it("never fill more beds than there are", () => {
    const model = createModel(buildPreset("highland"), "A");
    const state = runToEnd(model, 21);
    expect(state.days.some((d) => d.waiting > 0)).toBe(true);
    for (const d of state.days) if (d.levels[7]! > 0 || d.beds === HOSPITAL.bedsPerHospital) expect(d.hospital).toBeLessThanOrEqual(d.beds);
  });

  it("start on their day, on a threshold of reported cases, and stop after their duration", () => {
    const plan: PlanEntry[] = [
      { measure: "mask", level: 1, start: { kind: "day", day: 9 }, duration: 5 },
      { measure: "test", level: 2, start: { kind: "day", day: 1 }, duration: null },
      { measure: "closeSchools", level: 1, start: { kind: "cases", count: 5 }, duration: null },
    ];
    const state = runToEnd(createModel(rich(), plan), 11);
    expect(state.log.filter((e) => e.measure === "mask").map((e) => [e.day, e.kind])).toEqual([[9, "start"], [14, "stop"]]);
    const closed = state.log.find((e) => e.measure === "closeSchools")!.day;
    const week = (day: number) => state.days.slice(day - 6, day + 1).reduce((n, d) => n + d.reported, 0);
    expect(week(closed)).toBeGreaterThanOrEqual(5);
    expect(week(closed - 1)).toBeLessThan(5);
  });

  it("never cost more than the two ceilings, and stop for good at a ceiling", () => {
    const scenario = { ...riverside, budget: 600, tolerance: 60 };
    const state = everyDay(scenario, [always("test", 3), always("beds", 3), always("closeSchools"), always("mask")], 11, (s) => {
      expect(s.money).toBeLessThanOrEqual(scenario.budget + 1e-6);
      expect(s.social).toBeLessThanOrEqual(scenario.tolerance + 1e-6);
    });
    const stops = state.log.filter((e) => e.kind === "stop");
    expect(stops.map((e) => e.by)).toEqual(expect.arrayContaining(["money", "social"]));
    for (const e of stops) expect(state.log.some((l) => l.kind === "start" && l.measure === e.measure && l.day > e.day)).toBe(false);
  });

  it("do not change what the authorities cannot reach: a mask leaves the first day alone", () => {
    const [plain, masked] = [[], [always("mask")]].map((plan) => runToEnd(createModel(rich(), plan), 4));
    const firstCases = (s: SimState) => [...s.exposedAt.keys()].filter((p) => s.exposedAt[p] === 0);
    expect(firstCases(masked!)).toEqual(firstCases(plain!));
    for (const p of firstCases(plain!)) expect(masked!.infectiousUntil[p]).toBe(plain!.infectiousUntil[p]);
  });

  it("follow the player once the player has decided", () => {
    const model = createModel(rich(), [always("mask")]);
    const state = startSimulation(model, 4);
    for (let i = 0; i < 10; i++) step(model, state, 4);
    expect(state.levels[3]).toBe(1);
    intervene(state, { measure: "mask", level: 0 });
    for (let i = 0; i < 10; i++) step(model, state, 4);
    expect(state.levels[3]).toBe(0);
    expect(state.log.at(-1)).toMatchObject({ kind: "stop", by: "player", day: 11 });
  });
});

describe("what the authorities see", () => {
  it("comes later than the infection and misses cases", () => {
    const state = runToEnd(createModel(rich(), [always("test", 3)]), 11);
    const known = [...state.reportedAt.keys()].filter((p) => state.reportedAt[p] !== NEVER);
    expect(known.length).toBeGreaterThan(20);
    expect(known.length).toBeLessThan(totalInfected(state) * 0.7);
    for (const p of known) expect(state.reportedAt[p]!).toBeGreaterThan(state.infectiousAt[p]!);
  });

  it("does not end early when the outbreak does", () => {
    const state = runToEnd({ ...createModel(riverside, []), hazard: 0 }, 1);
    expect(state.day).toBe(HORIZON);
  });

  it("isolates contacts found by tracing", () => {
    const state = runToEnd(createModel(rich(), [always("test", 3), always("trace", 3), always("isolate")]), 11);
    const kept = [...state.isolatedUntil.keys()].filter((p) => state.isolatedUntil[p]! > 0 && state.reportedAt[p] === NEVER);
    expect(kept.length).toBeGreaterThan(0);
    expect(EFFECT.isolationDays).toBe(10);
  });
});

/** A morning and a day with full control over the state. */
function prepared(budget: number, spent: number) {
  const model = { ...createModel(riverside, []), budget, tolerance: 1000, hazard: 0 };
  const state = startSimulation(model, 1);
  state.money = spent;
  return { model, state, next: (n = 1) => Array.from({ length: n }).forEach(() => step(model, state, 1)) };
}

describe("a budget that is almost gone", () => {
  it("keeps the beds that run when more cannot be paid", () => {
    const { state, next } = prepared(100, 0);
    intervene(state, { measure: "beds", level: 1 });
    next();
    state.money = 60;
    intervene(state, { measure: "beds", level: 3 });
    next(2);
    expect(state.levels[M.beds]).toBe(1);
    expect(state.locked[M.beds]).toBe(false);
  });

  it("does not pay for a measure that cannot run for a day, and leaves the others on", () => {
    const { state, next } = prepared(1000, 0);
    intervene(state, { measure: "test", level: 1 });
    next();
    state.money = 1000 - MEASURE_INFO.vaccine.setup[0]! - 2;
    intervene(state, { measure: "vaccine", level: 1 });
    next();
    expect(state.levels[M.vaccine]).toBe(0);
    expect(state.levels[M.test]).toBe(1);
    expect(state.log.at(-1)).toMatchObject({ kind: "stop", measure: "vaccine", by: "money" });
  });
});

it("makes every order of beds wait", () => {
  const { model, state, next } = prepared(5000, 0);
  const [few, , many] = MEASURE_INFO.beds.sizes!;
  const own = model.town.hospitals * HOSPITAL.bedsPerHospital;
  const extra = () => bedsOf(model, state) - own;
  intervene(state, { measure: "beds", level: 1 });
  next(10);
  expect(extra()).toBe(few);
  intervene(state, { measure: "beds", level: 3 });
  next(EFFECT.bedDelay);
  expect(extra()).toBe(few);
  next();
  expect(extra()).toBe(many);
  intervene(state, { measure: "beds", level: 1 });
  next();
  expect(extra()).toBe(few);
});

describe("tests", () => {
  const scenario = rich({ disease: { ...riverside.disease, silentShare: 0 } });

  it("find everyone who needs a bed, whatever an earlier test said", () => {
    for (const plan of [[], [always("test")], scenario.plans.B]) {
      const end = everyDay(scenario, plan, 4, () => {});
      let patients = 0;
      end.needsBedAt.forEach((day, p) => {
        if (day >= end.resolvesAt[p]! || day > HORIZON - 5) return;
        patients++;
        expect(end.reportedAt[p]).toBeLessThanOrEqual(day + 3);
      });
      expect(patients).toBeGreaterThan(0);
    }
  });

  it("stay open to people who were tested or queued before they had symptoms", () => {
    const seen = new Set<number>();
    const model = createModel(scenario, scenario.plans.B);
    for (let seed = 0; seed < 6; seed++) {
      const state = startSimulation(model, seed);
      while (!isOver(state)) {
        step(model, state, seed);
        state.testing.forEach((t, p) => {
          // Without symptoms, only a known case or someone whose result is on its way is finished.
          if (t === 2 && state.onsetAt[p]! > state.day && state.reportedAt[p] === NEVER && !state.results.some((r) => r.person === p)) seen.add(p);
        });
      }
    }
    expect([...seen]).toEqual([]);
  });
});

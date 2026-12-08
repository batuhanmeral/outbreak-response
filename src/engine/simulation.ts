import { EFFECT, HORIZON, HOSPITAL, LAYER_WEIGHT, MEASURE_INFO, PROFILES, REPORTING, TRACING, type Profile } from "./catalog";
import { dice, gamma, lognormal, roll, roundRandomly, STREAM, type Dice } from "./rng";
import { buildTown, type Town } from "./town";
import {
  LAYERS,
  MEASURES,
  NEVER,
  STATUS,
  type DiseaseSettings,
  type Intervention,
  type Measure,
  type PlanEntry,
  type PlanId,
  type Scenario,
  type SimState,
  type StopReason,
} from "./types";

export const M = Object.fromEntries(MEASURES.map((m, i) => [m, i])) as Record<Measure, number>;
const HOME = LAYERS.indexOf("home");
const SCHOOL = LAYERS.indexOf("school");
const WORK = LAYERS.indexOf("work");
const TOWN = LAYERS.indexOf("town");

/** Days from infection until a case is infectious, has symptoms, and stops being infectious. */
export interface Course {
  latent: number;
  onset: number;
  infectious: number;
}

/** Everything that stays the same during an outbreak. */
export interface Model {
  town: Town;
  profile: Profile;
  disease: DiseaseSettings;
  /** Hazard of one contact of weight 1 with an average case. */
  hazard: number;
  course: (next: Dice) => Course;
  plan: PlanEntry[];
  budget: number;
  tolerance: number;
}

function naturalCourse(profile: Profile) {
  return (next: Dice): Course => {
    const onset = lognormal(next, profile.incubation.value, profile.incubationSigma);
    const latent = Math.max(1, roundRandomly(onset - profile.presymptomaticDays, next));
    const infectious = Math.max(1, roundRandomly(gamma(next, profile.infectiousDays, 6), next));
    return { latent, onset: Math.max(latent, roundRandomly(onset, next)), infectious };
  };
}

export const planOf = (scenario: Scenario, plan: PlanId | PlanEntry[]) => (typeof plan === "string" ? scenario.plans[plan] : plan);

export function createModel(scenario: Scenario, plan: PlanId | PlanEntry[], town = buildTown(scenario.town)): Model {
  const profile = PROFILES[scenario.disease.profile];
  return {
    town,
    profile,
    disease: scenario.disease,
    hazard: scenario.disease.r0 * profile.scale,
    course: naturalCourse(profile),
    plan: planOf(scenario, plan),
    budget: scenario.budget,
    tolerance: scenario.tolerance,
  };
}

/** Puts an infection in the books. All traits of the person come from their own dice. */
function infect(model: Model, state: SimState, seed: number, person: number, by: number, layer: number): void {
  const { profile, disease, town } = model;
  const next = dice(seed, STREAM.traits, person);
  const { day } = state;
  const silent = next() < disease.silentShare;
  const severeRoll = next();
  const course = model.course(next);
  const age = town.age[person]!;
  const protectedNow = state.vaccinatedAt[person]! + EFFECT.vaccineDelay <= day;
  const severe = !silent && severeRoll < profile.severe[age]! * (protectedNow ? EFFECT.vaccineSevere : 1);
  const k = profile.dispersion.value;

  state.counts[state.status[person]!]!--;
  state.status[person] = STATUS.incubating;
  state.counts[STATUS.incubating]!++;
  state.exposedAt[person] = day;
  state.infectiousAt[person] = day + course.latent;
  state.infectiousUntil[person] = day + course.latent + course.infectious;
  state.onsetAt[person] = silent ? NEVER : Math.min(day + course.onset, state.infectiousUntil[person]! - 1);
  state.resolvesAt[person] = state.infectiousUntil[person]!;
  if (severe) {
    const [soonest, latest] = HOSPITAL.delay;
    state.needsBedAt[person] = state.onsetAt[person]! + soonest + Math.floor(next() * (latest - soonest + 1));
    state.resolvesAt[person] = state.needsBedAt[person]! + Math.max(2, roundRandomly(gamma(next, HOSPITAL.stay, 4), next));
  }
  state.infectivity[person] = (Number.isFinite(k) ? gamma(next, 1, k) : 1) * (silent ? profile.silentInfectivity.value : 1);
  state.infector[person] = by;
  state.layer[person] = layer;
}

export function startSimulation(model: Model, seed: number): SimState {
  const n = model.town.size;
  const times = () => new Int16Array(n).fill(NEVER);
  const state: SimState = {
    day: 0,
    status: new Uint8Array(n),
    counts: [n, 0, 0, 0, 0, 0, 0],
    exposedAt: times(),
    infectiousAt: times(),
    infectiousUntil: times(),
    onsetAt: times(),
    needsBedAt: times(),
    resolvesAt: times(),
    infectivity: new Float32Array(n),
    infector: new Int16Array(n).fill(-1),
    layer: new Uint8Array(n),
    daysWithoutBed: new Uint8Array(n),
    reportedAt: times(),
    testing: new Uint8Array(n),
    isolatedUntil: new Int16Array(n),
    vaccinatedAt: times(),
    vaccineNext: 0,
    tests: [],
    results: [],
    traces: [],
    levels: MEASURES.map(() => 0),
    startedAt: MEASURES.map(() => -1),
    manual: MEASURES.map(() => -1),
    locked: MEASURES.map(() => false),
    blocked: MEASURES.map(() => 0),
    log: [],
    days: [],
    bedOrders: [],
    money: 0,
    social: 0,
  };
  const next = dice(seed, STREAM.first);
  let left = Math.min(model.disease.firstCases, n);
  while (left > 0) {
    const person = Math.floor(next() * n);
    if (state.status[person] !== STATUS.susceptible) continue;
    infect(model, state, seed, person, -1, TOWN);
    left--;
  }
  record(model, state, left, 0);
  return state;
}

export function cloneState(state: SimState): SimState {
  return {
    ...state,
    status: state.status.slice(),
    counts: [...state.counts],
    exposedAt: state.exposedAt.slice(),
    infectiousAt: state.infectiousAt.slice(),
    infectiousUntil: state.infectiousUntil.slice(),
    onsetAt: state.onsetAt.slice(),
    needsBedAt: state.needsBedAt.slice(),
    resolvesAt: state.resolvesAt.slice(),
    infectivity: state.infectivity.slice(),
    infector: state.infector.slice(),
    layer: state.layer.slice(),
    daysWithoutBed: state.daysWithoutBed.slice(),
    reportedAt: state.reportedAt.slice(),
    testing: state.testing.slice(),
    isolatedUntil: state.isolatedUntil.slice(),
    vaccinatedAt: state.vaccinatedAt.slice(),
    tests: [...state.tests],
    results: [...state.results],
    traces: [...state.traces],
    levels: [...state.levels],
    startedAt: [...state.startedAt],
    manual: [...state.manual],
    locked: [...state.locked],
    blocked: [...state.blocked],
    log: [...state.log],
    days: [...state.days],
    bedOrders: [...state.bedOrders],
  };
}

/** Records a decision of the player. It is ignored once the measure has run out of money or patience. */
export function intervene(state: SimState, { measure, level }: Pick<Intervention, "measure" | "level">): void {
  if (!state.locked[M[measure]]) state.manual[M[measure]] = level;
}

/** The level that applies from tomorrow, as far as today can tell. */
export function chosenLevel(state: SimState, measure: Measure): number {
  const m = M[measure];
  return state.manual[m]! >= 0 ? state.manual[m]! : state.levels[m]!;
}

/** Cases reported in the last seven days: what the authorities base their thresholds on. */
export function reportedLastWeek(state: SimState): number {
  return state.days.slice(-7).reduce((sum, d) => sum + d.reported, 0);
}

export function bedsOf(model: Model, state: SimState): number {
  const extra = state.bedOrders.reduce((sum, o) => (o.ready <= state.day ? sum + o.beds : sum), 0);
  return model.town.hospitals * HOSPITAL.bedsPerHospital + extra;
}

const PER_RESIDENT: ReadonlySet<Measure> = new Set(["test", "trace", "isolate", "mask", "vaccine"]);

/** What a measure costs per day, for a town of this size. */
export function dailyCost(measure: Measure, level: number, population: number): { money: number; social: number } {
  if (level <= 0) return { money: 0, social: 0 };
  const info = MEASURE_INFO[measure];
  const scale = PER_RESIDENT.has(measure) || measure === "closeSchools" || measure === "closeWork" ? population / 1000 : 1;
  return { money: info.money[level - 1]! * scale, social: info.social[level - 1]! };
}

export const setupCost = (measure: Measure, level: number) => (level <= 0 ? 0 : MEASURE_INFO[measure].setup[level - 1]!);

/** Tests, traced cases or doses per day for a town of this size. */
export function capacity(measure: "test" | "trace" | "vaccine", level: number, population: number): number {
  return level <= 0 ? 0 : Math.max(1, Math.round((MEASURE_INFO[measure].sizes![level - 1]! * population) / 1000));
}

/** Morning: results come back and the authorities learn about cases. */
function receiveResults(model: Model, state: SimState): number {
  let reported = 0;
  const later = [];
  for (const result of state.results) {
    if (result.ready > state.day) {
      later.push(result);
      continue;
    }
    const { person, positive, early } = result;
    if (person < 0) continue;
    if (!positive) {
      // A contact who was tested too early can be tested again when symptoms start.
      if (early && state.testing[person] === 2) state.testing[person] = 0;
      continue;
    }
    if (state.reportedAt[person] !== NEVER) continue;
    state.reportedAt[person] = state.day;
    state.isolatedUntil[person] = Math.max(state.isolatedUntil[person]!, state.day + EFFECT.isolationDays);
    state.traces.push({ person, since: state.day });
    reported++;
  }
  state.results = later;
  return reported;
}

/** Sets a level. Beds that are added take time to arrive, those given back leave at once. */
function setLevel(state: SimState, m: number, level: number): void {
  if (m === M.beds) {
    const size = (l: number) => (l > 0 ? MEASURE_INFO.beds.sizes![l - 1]! : 0);
    let change = size(level) - size(state.levels[m]!);
    if (change > 0) state.bedOrders.push({ beds: change, ready: state.day + EFFECT.bedDelay });
    while (change < 0) {
      const last = state.bedOrders.pop()!;
      change += last.beds;
      if (change > 0) state.bedOrders.push({ ...last, beds: change });
    }
  }
  state.levels[m] = level;
}

function stop(state: SimState, m: number, by: StopReason): void {
  setLevel(state, m, 0);
  state.log.push({ day: state.day, kind: "stop", measure: MEASURES[m]!, by });
}

/** Whether the budget covers the setup of a level and one day with everything that is on. */
export function affords(model: Model, state: SimState, measure: Measure, level: number): boolean {
  const setup = Math.max(0, setupCost(measure, level) - setupCost(measure, state.levels[M[measure]]!));
  const today = MEASURES.reduce((sum, other, o) => sum + dailyCost(other, other === measure ? level : state.levels[o]!, model.town.size).money, 0);
  return state.money + setup + today <= model.budget + 1e-9;
}

/** Turns measures on and off, and pays for the day. */
function decide(model: Model, state: SimState, reportedToday: number): void {
  const { day } = state;
  const lastWeek = reportedToday + state.days.slice(-6).reduce((sum, d) => sum + d.reported, 0);
  const starts: { measure: Measure; m: number; wanted: number; by: "player" | "plan" }[] = [];
  MEASURES.forEach((measure, m) => {
    if (state.locked[m]) return;
    const manual = state.manual[m]!;
    let wanted = 0;
    let by: StopReason = "player";
    if (manual >= 0) wanted = manual;
    else {
      const entry = model.plan.find((e) => e.measure === measure);
      if (!entry) return;
      by = "ended";
      const begun = state.startedAt[m]! >= 0;
      const due = entry.start.kind === "day" ? day >= entry.start.day : lastWeek >= entry.start.count;
      if (begun ? entry.duration === null || day < state.startedAt[m]! + entry.duration : due) wanted = entry.level;
    }
    if (wanted === state.levels[m]) return;
    if (wanted === 0) stop(state, m, by);
    else starts.push({ measure, m, wanted, by: manual >= 0 ? "player" : "plan" });
  });
  // After the stops, so that the money they free counts.
  for (const { measure, m, wanted, by } of starts) {
    const current = state.levels[m]!;
    if (wanted > current && !affords(model, state, measure, wanted)) {
      // What already runs is left alone.
      if (current > 0) state.manual[m] = current;
      else {
        stop(state, m, "money");
        state.locked[m] = true;
      }
      continue;
    }
    if (current === 0) state.startedAt[m] = day;
    state.money += Math.max(0, setupCost(measure, wanted) - setupCost(measure, current));
    setLevel(state, m, wanted);
    state.log.push({ day, kind: "start", measure, level: wanted, by });
  }

  // When a ceiling is reached, the measure that weighs most on it goes first and does not return.
  for (const kind of ["money", "social"] as const) {
    const ceiling = kind === "money" ? model.budget : model.tolerance;
    const costs = MEASURES.map((measure, m) => dailyCost(measure, state.levels[m]!, model.town.size)[kind]);
    let today = costs.reduce((a, b) => a + b, 0);
    while (today > 0 && state[kind] + today > ceiling + 1e-9) {
      const m = costs.indexOf(Math.max(...costs));
      today -= costs[m]!;
      costs[m] = 0;
      stop(state, m, kind);
      state.locked[m] = true;
      if (costs.every((c) => c === 0)) today = 0;
    }
  }
  MEASURES.forEach((measure, m) => {
    const cost = dailyCost(measure, state.levels[m]!, model.town.size);
    state.money += cost.money;
    state.social += cost.social;
  });
}

/** Moves every case along its course. Returns the number of people who need a bed and have none. */
function progress(model: Model, state: SimState, seed: number, beds: number): number {
  const { day, status, counts } = state;
  const move = (p: number, to: number) => {
    counts[status[p]!]!--;
    status[p] = to;
    counts[to]!++;
  };
  // First those who leave, so that their beds are free for the others.
  for (let p = 0; p < status.length; p++) {
    const s = status[p]!;
    if (s === STATUS.susceptible || s >= STATUS.recovered) continue;
    if (day >= state.resolvesAt[p]!) {
      const severe = state.needsBedAt[p] !== NEVER;
      const age = model.town.age[p]!;
      const stay = Math.max(1, state.resolvesAt[p]! - state.needsBedAt[p]!);
      const crowding = 1 + (HOSPITAL.crowding.value - 1) * Math.min(1, state.daysWithoutBed[p]! / stay);
      const risk = severe ? (model.profile.fatality[age]!.value / model.profile.severe[age]!) * crowding : 0;
      move(p, roll(seed, STREAM.traits, p, 1) < risk ? STATUS.dead : STATUS.recovered);
    } else if (s === STATUS.incubating && day >= state.infectiousAt[p]!) {
      move(p, day >= state.onsetAt[p]! ? STATUS.symptomatic : STATUS.silent);
    } else if (s === STATUS.silent && day >= state.onsetAt[p]!) {
      move(p, STATUS.symptomatic);
    }
  }
  const queue: number[] = [];
  for (let p = 0; p < status.length; p++) {
    if (status[p] === STATUS.symptomatic && day >= state.needsBedAt[p]!) queue.push(p);
  }
  queue.sort((a, b) => state.needsBedAt[a]! - state.needsBedAt[b]! || a - b);
  let waiting = 0;
  for (const p of queue) {
    if (counts[STATUS.hospital]! < beds) move(p, STATUS.hospital);
    else {
      waiting++;
      state.daysWithoutBed[p]!++;
    }
    // Whoever turns up at the hospital is tested there, with or without a testing program.
    if (state.testing[p] !== 3 && state.reportedAt[p] === NEVER) {
      state.testing[p] = 3;
      state.results.push({ person: p, ready: day + REPORTING.turnaround, positive: true, early: false });
    }
  }
  return waiting;
}

/** Which of the closable layers were open on a day, and with what share of contacts left. */
const openShare = (levels: readonly number[], layer: number) =>
  layer === SCHOOL && levels[M.closeSchools]! > 0 ? EFFECT.closedSchool : layer === WORK && levels[M.closeWork]! > 0 ? EFFECT.closedWork : 1;

/** Calls `visit` for everyone a person meets on a day. The same seed always gives the same meetings. */
function eachContact(town: Town, seed: number, person: number, day: number, visit: (other: number, layer: number, slot: number) => void): void {
  for (const other of town.households[town.home[person]!]!) if (other !== person) visit(other, HOME, other);

  let slot = 0;
  const meet = (pool: Int32Array, layer: number) => {
    const other = pool[Math.floor(roll(seed, STREAM.partner, person, day, slot) * pool.length)]!;
    if (other !== person) visit(other, layer, slot);
    slot++;
  };
  const kind = town.daily[person]!;
  if (kind > 0) {
    const { near, wide } = kind === 1 ? town.contacts.school : town.contacts.work;
    const layer = kind === 1 ? SCHOOL : WORK;
    for (let i = 0; i < near; i++) meet(town.groups[town.near[person]!]!, layer);
    for (let i = 0; i < wide; i++) meet(town.groups[town.wide[person]!]!, layer);
  }
  slot = 32;
  const count = Math.floor(town.contacts.town + roll(seed, STREAM.contact, person, day));
  const market = town.market[person]!;
  for (let i = 0; i < count; i++) {
    const local = market >= 0 && roll(seed, STREAM.contact, person, day, slot) < town.contacts.aroundMarket;
    meet(local ? town.groups[market]! : town.everyone, TOWN);
  }
}

/** Contacts of reported cases are called, told to stay home if isolation is on, and put first in the test queue. */
function trace(model: Model, state: SimState, seed: number): void {
  const { day } = state;
  const fresh = state.traces.filter((t) => day - t.since < REPORTING.patience);
  const level = state.levels[M.trace]!;
  if (level === 0) {
    state.traces = fresh;
    return;
  }
  const limit = capacity("trace", level, model.town.size);
  const first: { person: number; since: number }[] = [];
  for (const { person } of fresh.splice(0, limit)) {
    for (let d = Math.max(1, day - TRACING.lookBack); d < day; d++) {
      const levels = state.days[d]!.levels;
      eachContact(model.town, seed, person, d, (other, layer, slot) => {
        if (state.status[other]! >= STATUS.hospital && state.status[other] !== STATUS.recovered) return;
        if (state.reportedAt[other] !== NEVER) return;
        if (roll(seed, STREAM.recall, person, d, slot * 8 + layer) >= TRACING.recall[LAYERS[layer]!] * openShare(levels, layer)) return;
        state.isolatedUntil[other] = Math.max(state.isolatedUntil[other]!, day + EFFECT.isolationDays);
        if (state.testing[other] === 0 && state.levels[M.test]! > 0) {
          state.testing[other] = 1;
          first.push({ person: other, since: day });
        }
      });
    }
  }
  state.tests = [...first, ...state.tests];
  state.traces = fresh;
}

function test(model: Model, state: SimState, seed: number): void {
  const { day, status } = state;
  const level = state.levels[M.test]!;
  if (level === 0) {
    for (const t of state.tests) if (t.person >= 0 && state.testing[t.person] === 1) state.testing[t.person] = 0;
    state.tests = [];
    return;
  }
  for (let p = 0; p < status.length; p++) {
    if (status[p] !== STATUS.symptomatic || state.testing[p] !== 0 || day <= state.onsetAt[p]!) continue;
    if (roll(seed, STREAM.seeksTest, p) >= REPORTING.seeksTest) continue;
    state.testing[p] = 1;
    state.tests.push({ person: p, since: day });
  }
  const others = Math.floor(model.town.size * REPORTING.otherIllness + roll(seed, STREAM.otherIllness, day));
  for (let i = 0; i < others; i++) state.tests.push({ person: -1, since: day });

  const queue = state.tests.filter((t) => {
    const stays = day - t.since < REPORTING.patience && (t.person < 0 || state.testing[t.person] === 1);
    // People with symptoms give up. Contacts without any can still fall ill and ask for a test later.
    if (!stays && t.person >= 0 && state.testing[t.person] === 1) state.testing[t.person] = day >= state.onsetAt[t.person]! ? 2 : 0;
    return stays;
  });
  for (const { person } of queue.splice(0, capacity("test", level, model.town.size))) {
    const ill = person >= 0 && (status[person] === STATUS.silent || status[person] === STATUS.symptomatic);
    const positive = ill && roll(seed, STREAM.testResult, person, day) < REPORTING.sensitivity;
    if (person >= 0) state.testing[person] = 2;
    state.results.push({ person, ready: day + REPORTING.turnaround, positive, early: person >= 0 && day < state.onsetAt[person]! });
  }
  state.tests = queue;
}

function vaccinate(model: Model, state: SimState): void {
  const level = state.levels[M.vaccine]!;
  if (level === 0) return;
  const order = model.town.vaccineOrder;
  let doses = capacity("vaccine", level, model.town.size);
  while (doses > 0 && state.vaccineNext < order.length) {
    const p = order[state.vaccineNext++]!;
    // Only known cases, the dead and people in hospital are passed over: nobody knows who else had it.
    if (state.reportedAt[p] !== NEVER || state.status[p] === STATUS.dead || state.status[p] === STATUS.hospital) continue;
    state.vaccinatedAt[p] = state.day;
    doses--;
  }
}

const BLOCKERS = [M.mask, M.isolate, M.vaccine, M.closeSchools, M.closeWork];

/** Every infectious person meets others. Returns the number of new infections. */
function transmit(model: Model, state: SimState, seed: number): number {
  const { day, status, levels, isolatedUntil } = state;
  const isolating = levels[M.isolate]! > 0;
  const masked = levels[M.mask]! > 0;
  const factor = [1, 1, 1, 1, 1];
  let infections = 0;
  for (let p = 0; p < status.length; p++) {
    const s = status[p]!;
    if ((s !== STATUS.silent && s !== STATUS.symptomatic) || day >= state.infectiousUntil[p]!) continue;
    const force = model.hazard * state.infectivity[p]!;
    eachContact(model.town, seed, p, day, (other, layer, slot) => {
      if (status[other] !== STATUS.susceptible) return;
      const hazard = force * LAYER_WEIGHT[LAYERS[layer]!];
      // Infection happens when the hazard beats this threshold, so measures can be compared on the same roll.
      const threshold = -Math.log(1 - roll(seed, STREAM.infection, p * 4096 + other, day, slot * 8 + layer));
      if (threshold >= hazard) return;

      const apart = isolating && (isolatedUntil[p]! > day || isolatedUntil[other]! > day);
      factor[0] = masked && layer !== HOME ? EFFECT.mask.value : 1;
      factor[1] = apart ? (layer === HOME ? EFFECT.isolationHome : EFFECT.isolationOutside) : 1;
      factor[2] = state.vaccinatedAt[other]! + EFFECT.vaccineDelay <= day ? EFFECT.vaccineInfection : 1;
      factor[3] = layer === SCHOOL ? openShare(levels, layer) : 1;
      factor[4] = layer === WORK ? openShare(levels, layer) : 1;
      const left = hazard * factor[0] * factor[1] * factor[2] * factor[3] * factor[4];
      if (threshold < left) {
        infect(model, state, seed, other, p, layer);
        infections++;
        return;
      }
      for (let f = 0; f < 5; f++) if (threshold < left / factor[f]!) state.blocked[BLOCKERS[f]!]!++;
    });
  }
  return infections;
}

function record(model: Model, state: SimState, waiting: number, reported: number, infected = model.disease.firstCases): void {
  const { counts } = state;
  state.days.push({
    infected,
    reported,
    active: counts[1]! + counts[2]! + counts[3]! + counts[4]!,
    hospital: counts[STATUS.hospital]!,
    waiting,
    beds: bedsOf(model, state),
    deaths: counts[STATUS.dead]!,
    pending: state.tests.length + state.results.length,
    money: state.money,
    social: state.social,
    levels: [...state.levels],
  });
}

/** Simulates one day. */
export function step(model: Model, state: SimState, seed: number): void {
  state.day++;
  const reported = receiveResults(model, state);
  decide(model, state, reported);
  const waiting = progress(model, state, seed, bedsOf(model, state));
  trace(model, state, seed);
  test(model, state, seed);
  vaccinate(model, state);
  const infected = transmit(model, state, seed);
  record(model, state, waiting, reported, infected);
}

/**
 * Every outbreak is played for the same number of days. Stopping when the last
 * case recovers would tell the authorities something they cannot know.
 */
export const isOver = (state: SimState) => state.day >= HORIZON;

export function runToEnd(model: Model, seed: number, interventions: readonly Intervention[] = []): SimState {
  const state = startSimulation(model, seed);
  applyDue(state, interventions);
  while (!isOver(state)) {
    step(model, state, seed);
    applyDue(state, interventions);
  }
  return state;
}

export function applyDue(state: SimState, interventions: readonly Intervention[]): void {
  for (const action of interventions) if (action.day === state.day) intervene(state, action);
}

export const totalInfected = (state: SimState) => state.status.length - state.counts[STATUS.susceptible]!;

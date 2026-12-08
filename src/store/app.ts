import { create } from "zustand";
import { HORIZON } from "@/engine/catalog";
import { buildPreset, diseaseDefaults, type PresetId } from "@/engine/presets";
import { LIMITS, type Exercise, type SharedDocument } from "@/engine/scenario";
import { blockAt, isFree } from "@/engine/town";
import type { DiseaseSettings, Intervention, PlaceKind, PlanEntry, PlanId, ProfileId, Scenario, TownSettings } from "@/engine/types";
import { currentFrame, isCurrent, moveTo, respond, startRecording, type Recording } from "@/lib/exercise";
import { inBlock, nearestBlock } from "@/lib/town-map";

export type View = "build" | "outbreak" | "analysis" | "report";
export const VIEWS: View[] = ["build", "outbreak", "analysis", "report"];
export type Notice = { key: "imported" | "opened" | "syntax" | "schema" | "size" | "branched"; detail?: string };

const HISTORY = 100;
/** Edits with the same tag inside this window become one undo step. */
const MERGE_MS = 1200;
/** Earlier branches of the same outbreak that can be opened again. */
const BRANCHES = 5;

interface AppState {
  ready: boolean;
  view: View;
  scenario: Scenario;
  past: Scenario[];
  future: Scenario[];
  lastEdit: { tag: string; at: number } | null;
  plan: PlanId;
  /** Building selected on the map. */
  place: string | null;
  notice: (Notice & { id: number }) | null;

  recording: Recording | null;
  /** The last outbreak of the plan that is not on screen, with all that belongs to it. */
  parked: Partial<Record<PlanId, Pick<AppState, "branches" | "revealed"> & { recording: Recording }>>;
  /** Courses that a decision in the past has replaced, newest first. */
  branches: Recording[];
  playing: boolean;
  /** Days per second. */
  speed: number;
  /** Shows only what was reported. */
  official: boolean;
  /** Whether the player has agreed to see what really happened in this outbreak. */
  revealed: boolean;

  setView: (view: View) => void;
  setPlan: (plan: PlanId) => void;
  selectPlace: (id: string | null) => void;
  notify: (notice: Notice | null) => void;

  edit: (change: (scenario: Scenario) => Scenario, tag?: string) => void;
  undo: () => void;
  redo: () => void;
  openPreset: (id: PresetId) => void;
  openDocument: (doc: SharedDocument, options?: { view?: View; plan?: PlanId; cursor?: number; official?: boolean }) => void;
  setTown: (change: Partial<TownSettings>, tag?: string) => void;
  setDisease: (change: Partial<DiseaseSettings>, tag?: string) => void;
  setProfile: (profile: ProfileId) => void;
  addPlace: (kind: PlaceKind) => void;
  movePlace: (id: string, block: number) => void;
  removePlace: (id: string) => void;
  setEntry: (entry: PlanEntry) => void;
  removeEntry: (measure: PlanEntry["measure"]) => void;
  copyPlan: () => void;

  ensureRecording: () => void;
  startOutbreak: (exercise?: Partial<Exercise>) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setOfficial: (official: boolean) => void;
  reveal: () => void;
  seek: (day: number) => void;
  advance: () => void;
  decide: (choice: Pick<Intervention, "measure" | "level">) => void;
  openBranch: (index: number) => void;
}

/** Puts the current outbreak aside when another plan takes its place. */
const park = ({ recording, branches, revealed, parked }: AppState, next: PlanId): AppState["parked"] =>
  recording && recording.plan !== next ? { ...parked, [recording.plan]: { recording, branches, revealed } } : parked;

export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;

export const useApp = create<AppState>()((set, get) => {
  const replace = (scenario: Scenario, state: AppState): Partial<AppState> => ({
    scenario,
    playing: false,
    place: scenario.town.places.some((p) => p.id === state.place) ? state.place : null,
  });
  const fresh = { branches: [], playing: false, revealed: false };

  return {
    ready: false,
    view: "build",
    scenario: buildPreset("riverside"),
    past: [],
    future: [],
    lastEdit: null,
    plan: "A",
    place: null,
    notice: null,
    recording: null,
    parked: {},
    branches: [],
    playing: false,
    speed: 5,
    official: true,
    revealed: false,

    setView: (view) => {
      set({ view, playing: false });
      if (view === "outbreak" || view === "report") get().ensureRecording();
    },
    setPlan: (plan) => {
      if (plan === get().plan) return;
      set({ plan, playing: false });
      if (get().view !== "build") get().ensureRecording();
    },
    selectPlace: (place) => set({ place }),
    notify: (notice) => set({ notice: notice && { ...notice, id: (get().notice?.id ?? 0) + 1 } }),

    edit: (change, tag) =>
      set((state) => {
        const scenario = change(state.scenario);
        if (scenario === state.scenario) return state;
        const now = performance.now();
        const merge = tag !== undefined && state.lastEdit?.tag === tag && now - state.lastEdit.at < MERGE_MS;
        return {
          ...replace(scenario, state),
          past: merge ? state.past : [...state.past.slice(1 - HISTORY), state.scenario],
          future: [],
          lastEdit: tag === undefined ? null : { tag, at: now },
        };
      }),
    undo: () =>
      set((state) => {
        const previous = state.past.at(-1);
        if (!previous) return state;
        return { ...replace(previous, state), past: state.past.slice(0, -1), future: [state.scenario, ...state.future], lastEdit: null };
      }),
    redo: () =>
      set((state) => {
        const [next, ...rest] = state.future;
        if (!next) return state;
        return { ...replace(next, state), past: [...state.past, state.scenario], future: rest, lastEdit: null };
      }),
    openPreset: (id) => {
      get().edit(() => buildPreset(id));
      set({ ...fresh, view: "build", plan: "A", place: null, recording: null, parked: {} });
    },
    openDocument: ({ scenario, exercise }, options = {}) => {
      get().edit(() => scenario);
      const plan = options.plan ?? exercise?.plan ?? "A";
      const recording = exercise ? moveTo(startRecording(scenario, exercise), options.cursor ?? 0) : null;
      const view = options.view ?? (recording ? "outbreak" : "build");
      set({ ...fresh, view, plan, recording, parked: {}, place: null, official: options.official ?? true });
      if (view === "outbreak" || view === "report") get().ensureRecording();
    },

    setTown: (change, tag) => get().edit((s) => ({ ...s, town: { ...s.town, ...change } }), tag),
    setDisease: (change, tag) => get().edit((s) => ({ ...s, disease: { ...s.disease, ...change } }), tag),
    setProfile: (profile) =>
      get().edit((s) => (s.disease.profile === profile ? s : { ...s, disease: diseaseDefaults(profile, s.disease.firstCases) })),
    addPlace: (kind) => {
      const { places } = get().scenario.town;
      const block = nearestBlock(...inBlock(blockAt(7, 4), 0.5, 0.5), (b) => isFree(places, b));
      if (block === null || places.length >= LIMITS.places) return;
      let n = places.length + 1;
      while (places.some((p) => p.id === `${kind}-${n}`)) n++;
      const id = `${kind}-${n}`;
      get().setTown({ places: [...places, { id, kind, block }] });
      set({ place: id });
    },
    movePlace: (id, block) => {
      const { places } = get().scenario.town;
      if (isFree(places, block)) get().setTown({ places: places.map((p) => (p.id === id ? { ...p, block } : p)) }, `move ${id}`);
    },
    removePlace: (id) => get().setTown({ places: get().scenario.town.places.filter((p) => p.id !== id) }),
    setEntry: (entry) =>
      get().edit((s) => {
        const { plan } = get();
        const entries = s.plans[plan];
        const known = entries.some((e) => e.measure === entry.measure);
        const next = known ? entries.map((e) => (e.measure === entry.measure ? entry : e)) : [...entries, entry];
        return { ...s, plans: { ...s.plans, [plan]: next } };
      }, `entry ${get().plan} ${entry.measure}`),
    removeEntry: (measure) =>
      get().edit((s) => {
        const { plan } = get();
        return { ...s, plans: { ...s.plans, [plan]: s.plans[plan].filter((e) => e.measure !== measure) } };
      }),
    copyPlan: () =>
      get().edit((s) => {
        const { plan } = get();
        return { ...s, plans: { ...s.plans, [plan]: s.plans[plan === "A" ? "B" : "A"] } };
      }),

    ensureRecording: () => {
      const { recording, branches, revealed, parked, scenario, plan } = get();
      const kept = recording?.plan === plan ? { recording, branches, revealed } : parked[plan];
      if (!kept || !isCurrent(kept.recording, scenario)) return get().startOutbreak();
      set((s) => ({
        ...kept,
        recording: kept.recording.scenario === scenario ? kept.recording : { ...kept.recording, scenario },
        parked: park(s, plan),
      }));
    },
    startOutbreak: (exercise = {}) => {
      const { scenario, plan } = get();
      const full: Exercise = { plan, seed: scenario.seed, interventions: [], ...exercise };
      set((s) => ({ ...fresh, recording: startRecording(scenario, full), parked: park(s, full.plan), plan: full.plan }));
    },
    setPlaying: (playing) =>
      set((s) => {
        if (!s.recording) return s;
        // Playing from the last day starts over.
        const restart = playing && s.recording.cursor >= HORIZON;
        return { playing, recording: restart ? moveTo(s.recording, 0) : s.recording };
      }),
    setSpeed: (speed) => set({ speed }),
    setOfficial: (official) => set((s) => ({ official, revealed: s.revealed || !official })),
    reveal: () => set({ revealed: true }),
    seek: (day) => set((s) => (s.recording ? { recording: moveTo(s.recording, day), playing: false } : s)),
    advance: () =>
      set((s) => {
        if (!s.recording) return s;
        const recording = moveTo(s.recording, s.recording.cursor + 1);
        return { recording, playing: s.playing && recording.cursor < HORIZON };
      }),
    decide: (choice) => {
      const { recording, branches, notify } = get();
      if (!recording || recording.interventions.length >= LIMITS.interventions) return;
      const next = respond(recording, choice);
      if (!next) return;
      // After a reload the later days are not simulated yet, but their decisions are known.
      const hadFuture = recording.cursor < recording.frames.length - 1 || recording.interventions.some((i) => i.day > recording.cursor);
      set({ recording: next, branches: hadFuture ? [recording, ...branches].slice(0, BRANCHES) : branches });
      if (hadFuture) notify({ key: "branched", detail: String(currentFrame(recording).day) });
    },
    openBranch: (index) =>
      set((s) => {
        const branch = s.branches[index];
        if (!branch || !s.recording) return s;
        const others = s.branches.filter((_, i) => i !== index);
        return { recording: branch, branches: [s.recording, ...others].slice(0, BRANCHES), playing: false };
      }),
  };
});

export function documentOf({ scenario, recording }: Pick<AppState, "scenario" | "recording">, withExercise = true): SharedDocument {
  if (!withExercise || !recording || !isCurrent(recording, scenario)) return { scenario };
  const { plan, seed, interventions } = recording;
  return { scenario, exercise: { plan, seed, interventions } };
}

import type { Exercise } from "@/engine/scenario";
import { applyDue, chosenLevel, cloneState, createModel, intervene, isOver, M, startSimulation, step, type Model } from "@/engine/simulation";
import type { Intervention, Scenario, SimState } from "@/engine/types";
import { simulationKey } from "./simulation-key";

/** An outbreak with one snapshot per day, so that rewinding is instant. */
export interface Recording extends Exercise {
  scenario: Scenario;
  model: Model;
  frames: SimState[];
  cursor: number;
}

export function startRecording(scenario: Scenario, exercise: Exercise): Recording {
  const model = createModel(scenario, exercise.plan);
  const first = startSimulation(model, exercise.seed);
  applyDue(first, exercise.interventions);
  return { ...exercise, scenario, model, frames: [first], cursor: 0 };
}

/** Whether the outbreak would still go the same way in this version of the scenario. */
export const isCurrent = (recording: Recording, scenario: Scenario): boolean =>
  recording.scenario === scenario || simulationKey(recording.scenario, recording.plan) === simulationKey(scenario, recording.plan);

/** Moves to a day, simulating those that were not reached yet. */
export function moveTo(recording: Recording, target: number): Recording {
  const frames = [...recording.frames];
  while (frames.length <= target && !isOver(frames.at(-1)!)) {
    const state = cloneState(frames.at(-1)!);
    step(recording.model, state, recording.seed);
    applyDue(state, recording.interventions);
    frames.push(state);
  }
  return { ...recording, frames, cursor: Math.max(0, Math.min(target, frames.length - 1)) };
}

/** Applies a decision on the current day and drops everything that came after it. */
export function respond(recording: Recording, choice: Pick<Intervention, "measure" | "level">): Recording | null {
  const state = cloneState(currentFrame(recording));
  if (isOver(state) || state.locked[M[choice.measure]] || chosenLevel(state, choice.measure) === choice.level) return null;
  intervene(state, choice);
  const kept = recording.interventions.filter((i) => i.day < state.day || (i.day === state.day && i.measure !== choice.measure));
  return {
    ...recording,
    interventions: [...kept, { day: state.day, ...choice }],
    frames: [...recording.frames.slice(0, recording.cursor), state],
  };
}

export const currentFrame = (recording: Recording): SimState => recording.frames[recording.cursor]!;

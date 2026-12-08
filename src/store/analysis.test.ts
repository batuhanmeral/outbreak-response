import { expect, it, vi } from "vitest";
import { buildPreset } from "@/engine/presets";
import { runBatch, type BatchJob } from "@/engine/montecarlo";
import { startRecording } from "@/lib/exercise";
import { useAnalysis } from "./analysis";

vi.mock("@/worker/pool", () => ({
  isAbort: (error: unknown) => (error as Error).name === "AbortError",
  sharedPool: () => ({
    run: async (job: BatchJob, { signal }: { signal: AbortSignal }) => {
      await Promise.resolve();
      signal.throwIfAborted();
      return runBatch({ ...job, count: Math.min(job.count, 2) });
    },
  }),
}));

it("a report and a comparison do not stop each other, and one can be cancelled alone", async () => {
  const scenario = buildPreset("riverside");
  const recording = startRecording(scenario, { plan: "A", seed: 11, interventions: [] });
  const both = [useAnalysis.getState().compare(scenario, 2), useAnalysis.getState().investigate(recording)];
  expect(Object.keys(useAnalysis.getState().jobs)).toEqual(["comparison", "findings"]);
  useAnalysis.getState().cancel("findings");
  await Promise.all(both);
  const { comparison, findings, jobs } = useAnalysis.getState();
  expect(comparison!.A).toHaveLength(2);
  expect(findings).toBeNull();
  expect(jobs).toEqual({ comparison: undefined, findings: undefined });
});

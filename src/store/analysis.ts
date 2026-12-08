import { create } from "zustand";
import { AS_PLANNED, jobFor, type BatchJob, type Row, type Variant } from "@/engine/montecarlo";
import { MEASURES, type Measure, type PlanId, type Scenario } from "@/engine/types";
import type { Recording } from "@/lib/exercise";
import { simulationKey } from "@/lib/simulation-key";
import { isAbort, sharedPool } from "@/worker/pool";

export interface Comparison {
  key: string;
  hospitals: number;
  A: Row[];
  B: Row[];
}

/** The outbreak on screen first, then the shared ones. */
export interface Outcome {
  own: Row;
  others: Row[];
}

export interface Finding {
  measure: Measure;
  without: Outcome;
  earlier: Outcome;
}

export interface Findings {
  key: string;
  planned: Outcome;
  items: Finding[];
}

type Kind = "comparison" | "findings";

interface AnalysisState {
  comparison: Comparison | null;
  findings: Findings | null;
  jobs: Partial<Record<Kind, { done: number; total: number }>>;
  failed: Partial<Record<Kind, string>>;
  compare: (scenario: Scenario, runs: number) => Promise<void>;
  investigate: (recording: Recording) => Promise<void>;
  cancel: (kind: Kind) => void;
}

/** Shared outbreaks behind each average in the report. */
export const REPORT_RUNS = 100;
export const DAYS_EARLIER = 7;

export const findingsKey = ({ scenario, plan, seed, interventions }: Recording) => JSON.stringify([simulationKey(scenario, plan), seed, interventions]);

const controllers: Partial<Record<Kind, AbortController>> = {};

export const useAnalysis = create<AnalysisState>()((set) => {
  const report = (kind: Kind, job?: { done: number; total: number }, failed?: string) =>
    set((s) => ({ jobs: { ...s.jobs, [kind]: job }, failed: { ...s.failed, [kind]: failed } }));

  /** Starts a job, replacing the one of the same kind that is running. */
  const launch = async (kind: Kind, jobs: BatchJob[], finish: (rows: Row[][]) => Partial<AnalysisState>) => {
    controllers[kind]?.abort();
    const own = new AbortController();
    controllers[kind] = own;
    const total = jobs.reduce((sum, j) => sum + j.count, 0);
    const done = jobs.map(() => 0);
    report(kind, { done: 0, total });
    try {
      const rows = await Promise.all(
        jobs.map((job, i) =>
          sharedPool().run(job, {
            signal: own.signal,
            onBatch: (n) => {
              done[i] = n;
              if (controllers[kind] === own) report(kind, { done: done.reduce((a, b) => a + b, 0), total });
            },
          }),
        ),
      );
      if (controllers[kind] !== own) return;
      set(finish(rows));
      report(kind);
    } catch (error) {
      if (controllers[kind] !== own) return;
      own.abort();
      report(kind, undefined, isAbort(error) ? undefined : String(error instanceof Error ? error.message : error));
    }
  };

  return {
    comparison: null,
    findings: null,
    jobs: {},
    failed: {},

    compare: (scenario, runs) =>
      launch(
        "comparison",
        (["A", "B"] as PlanId[]).map((id) => jobFor(scenario, id, 0, runs)),
        ([A, B]) => ({ comparison: { key: simulationKey(scenario), hospitals: scenario.town.places.filter((p) => p.kind === "hospital").length, A: A!, B: B! } }),
      ),

    investigate: (recording) => {
      const { scenario, plan, seed, interventions } = recording;
      const plans = scenario.plans[plan];
      const used = MEASURES.filter((m) => plans.some((e) => e.measure === m) || interventions.some((i) => i.measure === m && i.level > 0));
      const variants: Variant[] = [
        AS_PLANNED,
        ...used.flatMap((measure): Variant[] => [
          { kind: "without", measure },
          { kind: "earlier", measure, days: DAYS_EARLIER },
        ]),
      ];
      const jobs = variants.map((variant) => ({ scenario: { ...scenario, seed }, plan: plans, interventions, variant, start: -1, count: REPORT_RUNS + 1 }));
      return launch("findings", jobs, (all) => {
        const outcomes = all.map(([own, ...others]): Outcome => ({ own: own!, others }));
        const items = used.map((measure, i): Finding => ({ measure, without: outcomes[1 + i * 2]!, earlier: outcomes[2 + i * 2]! }));
        return { findings: { key: findingsKey(recording), planned: outcomes[0]!, items } };
      });
    },

    cancel: (kind) => {
      controllers[kind]?.abort();
      delete controllers[kind];
      report(kind);
    },
  };
});

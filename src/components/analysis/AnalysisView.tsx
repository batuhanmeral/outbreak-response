"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { HOSPITAL } from "@/engine/catalog";
import { duel, meanDifference, METRICS, spreadOf, type Row } from "@/engine/montecarlo";
import type { PlanId } from "@/engine/types";
import { useLabels } from "@/lib/labels";
import { simulationKey } from "@/lib/simulation-key";
import { useAnalysis, type Comparison } from "@/store/analysis";
import { useApp } from "@/store/app";
import { Intervals, PlanKey } from "./Intervals";
import { Occupancy } from "./Occupancy";

const RUNS = [200, 500, 1000];
/** Below this many cases an outbreak counts as one that died out. */
const SMALL = 50;

export function AnalysisView() {
  const t = useTranslations("analysis");
  const { number } = useLabels();
  const scenario = useApp((s) => s.scenario);
  const [runs, setRuns] = useState(500);
  const comparison = useAnalysis((s) => s.comparison);
  const own = useAnalysis((s) => s.jobs.comparison);
  const failed = useAnalysis((s) => s.failed.comparison);
  const { compare, cancel } = useAnalysis.getState();
  return (
    <div className="mx-auto max-w-5xl px-6 py-7">
      <h2 className="text-2xl">{t("title")}</h2>
      <p className="mt-1 max-w-prose text-ink-2">{t("intro")}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          {t("runs")}
          <select className="field w-auto" value={runs} disabled={!!own} onChange={(e) => setRuns(Number(e.target.value))}>
            {RUNS.map((n) => (
              <option key={n} value={n}>
                {number(n)}
              </option>
            ))}
          </select>
        </label>
        {own ? (
          <button type="button" className="btn" onClick={() => cancel("comparison")}>
            {t("cancel")}
          </button>
        ) : (
          <button type="button" className="btn btn-main" onClick={() => void compare(scenario, runs)}>
            {t("run")}
          </button>
        )}
        {own && <Progress text={t("progress", { done: number(own.done), total: number(own.total) })} share={own.done / own.total} />}
      </div>
      {failed && (
        <p role="alert" className="mt-4 font-semibold">
          {t("failed", { detail: failed })}
        </p>
      )}
      {comparison ? (
        <Results comparison={comparison} stale={comparison.key !== simulationKey(scenario)} />
      ) : (
        !own && <p className="mt-10 max-w-prose text-base text-ink-2">{t("empty")}</p>
      )}
    </div>
  );
}

export function Progress({ text, share }: { text: string; share: number }) {
  return (
    <div className="flex min-w-60 flex-1 items-center gap-3">
      <progress className="sr-only" value={share} max={1} aria-label={text} />
      <div aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-line">
        <div className="h-full bg-ink" style={{ width: `${share * 100}%` }} />
      </div>
      <span className="text-ink-2 tabular-nums">{text}</span>
    </div>
  );
}

function Results({ comparison, stale }: { comparison: Comparison; stale: boolean }) {
  const t = useTranslations("analysis");
  const plans: Record<PlanId, Row[]> = { A: comparison.A, B: comparison.B };
  return (
    <div className={stale ? "opacity-60" : ""}>
      {stale && (
        <p role="status" className="mt-6 font-bold">
          {t("stale")}
        </p>
      )}
      <Verdict {...comparison} />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <PlanKey />
        <p className="hint">{t("legend")}</p>
      </div>
      <Intervals rows={plans} />
      <Occupancy rows={plans} beds={comparison.hospitals * HOSPITAL.bedsPerHospital} />
      <Numbers rows={plans} />
    </div>
  );
}

function Verdict({ A, B }: Comparison) {
  const t = useTranslations();
  const { number, percent, signed } = useLabels();
  const { mean, low, high } = meanDifference(A, B, "infected");
  const clear = low > 0 || high < 0;
  const best: PlanId = mean < 0 ? "A" : "B";
  const { better } = best === "A" ? duel(A, B, "infected") : duel(B, A, "infected");
  const sign = best === "A" ? 1 : -1;
  const [from, to] = [low * sign, high * sign].toSorted((a, b) => a - b) as [number, number];
  const numbers = { mean: signed(mean * sign), low: signed(from), high: signed(to) };
  const small = (rows: Row[]) => percent(rows.filter((r) => r.infected < SMALL).length / rows.length);
  return (
    <div className="mt-8 max-w-3xl">
      <p className="text-xl font-bold">
        {clear
          ? t("analysis.fewer", { plan: t(`plan.${best}`), runs: number(A.length), share: percent(better / A.length), ...numbers })
          : t("analysis.even", numbers)}
      </p>
      <p className="mt-2 text-ink-2">{t("analysis.small", { a: small(A), b: small(B) })}</p>
    </div>
  );
}

function Numbers({ rows }: { rows: Record<PlanId, Row[]> }) {
  const t = useTranslations();
  const { number } = useLabels();
  return (
    <section className="mt-10">
      <h2 className="text-xl">{t("analysis.tableTitle")}</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <td />
              {(["A", "B"] as PlanId[]).map((plan) => (
                <th key={plan} scope="colgroup" colSpan={3} className="text-center!">
                  {t(`plan.${plan}`)}
                </th>
              ))}
            </tr>
            <tr>
              <td />
              {["A", "B"].flatMap((plan) =>
                (["median", "range", "mean"] as const).map((key) => (
                  <th key={plan + key} scope="col" className="num">
                    {t(`analysis.${key}`)}
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {METRICS.map((metric) => (
              <tr key={metric}>
                <th scope="row">{t(`metric.${metric}`)}</th>
                {(["A", "B"] as PlanId[]).flatMap((plan) => {
                  const s = spreadOf(rows[plan].map((r) => r[metric]));
                  return [number(s.median), `${number(s.low)}-${number(s.high)}`, number(s.mean, s.mean < 20 ? 1 : 0)].map((text, i) => (
                    <td key={plan + i} className="num">
                      {text}
                    </td>
                  ));
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

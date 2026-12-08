"use client";

import { useEffect } from "react";
import { useTranslations } from "use-intl";
import { firstStart, meanDifference, type Metric } from "@/engine/montecarlo";
import { M } from "@/engine/simulation";
import type { SimState } from "@/engine/types";
import type { Recording } from "@/lib/exercise";
import { useLabels } from "@/lib/labels";
import { DAYS_EARLIER, findingsKey, REPORT_RUNS, useAnalysis, type Finding, type Outcome } from "@/store/analysis";
import { Progress } from "../analysis/AnalysisView";

/** What each measure changed, and what a week would have changed. */
export function Contributions({ recording, end }: { recording: Recording; end: SimState }) {
  const t = useTranslations("report");
  const failedText = useTranslations("analysis");
  const { number } = useLabels();
  const { findings, job, failed } = useAnalysis();
  const { investigate } = useAnalysis.getState();
  const key = findingsKey(recording);
  const ready = findings?.key === key ? findings : null;
  const running = job?.kind === "findings";

  useEffect(() => {
    if (useAnalysis.getState().findings?.key !== key) void useAnalysis.getState().investigate(recording);
    return () => {
      if (useAnalysis.getState().job?.kind === "findings") useAnalysis.getState().cancel();
    };
    // The key says everything about the outbreak that matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <section className="mt-12">
      <h2 className="text-xl">{t("measures")}</h2>
      <p className="mt-1 max-w-3xl text-ink-2">{t("measuresHint", { days: DAYS_EARLIER, runs: REPORT_RUNS })}</p>
      {running && (
        <div className="mt-4">
          <Progress text={t("computing", { done: number(job.done), total: number(job.total) })} share={job.done / job.total} />
        </div>
      )}
      {failed && !running && (
        <p role="alert" className="mt-4 font-semibold">
          {failedText("failed", { detail: failed })}
        </p>
      )}
      {!ready && !running && (
        <button type="button" className="btn mt-4" onClick={() => void investigate(recording)}>
          {t("compute")}
        </button>
      )}
      {ready && ready.items.length === 0 && <p className="mt-4">{t("noMeasures")}</p>}
      {ready && ready.items.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="data-table min-w-3xl">
            <thead>
              <tr>
                <td rowSpan={2} />
                <th scope="colgroup" colSpan={2}>
                  {t("without")}
                </th>
                <th scope="colgroup" colSpan={2}>
                  {t("earlier", { days: DAYS_EARLIER })}
                </th>
                <th scope="col" rowSpan={2} className="num">
                  {t("blocked")}
                </th>
              </tr>
              <tr>
                {["without", "earlier"].flatMap((group) => [
                  <th key={`${group}1`} scope="col">
                    {t("thisOne")}
                  </th>,
                  <th key={`${group}2`} scope="col">
                    {t("average")}
                  </th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {ready.items.map((item) => (
                <Item key={item.measure} item={item} planned={ready.planned} end={end} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Item({ item, planned, end }: { item: Finding; planned: Outcome; end: SimState }) {
  const t = useTranslations();
  const { number } = useLabels();
  const { measure, without, earlier } = item;
  const started = firstStart(end, measure);
  const stopsSpread = !["test", "trace", "beds"].includes(measure);
  return (
    <tr>
      <th scope="row">{t(`measure.${measure}.name`)}</th>
      {started ? (
        <td>
          <Own a={without} b={planned} />
        </td>
      ) : (
        <td className="text-ink-2">{t("report.neverStarted")}</td>
      )}
      <td>
        <Average a={without} b={planned} />
      </td>
      {!started ? (
        <td className="text-ink-2">{t("report.neverStarted")}</td>
      ) : started.day <= 1 ? (
        <td className="text-ink-2">{t("report.sinceFirst")}</td>
      ) : (
        <td>
          <Own a={earlier} b={planned} />
        </td>
      )}
      <td>{started?.day === 1 ? "" : <Average a={earlier} b={planned} />}</td>
      <td className="num">{stopsSpread && started ? number(end.blocked[M[measure]]!) : ""}</td>
    </tr>
  );
}

function Own({ a, b }: { a: Outcome; b: Outcome }) {
  const t = useTranslations("report");
  const { signed } = useLabels();
  const by = (metric: Metric) => signed(a.own[metric] - b.own[metric]);
  return (
    <>
      <span className="font-bold tabular-nums">{t("difference", { value: by("infected") })}</span>
      <span className="block text-ink-2 tabular-nums">{t("deathsToo", { value: by("deaths") })}</span>
    </>
  );
}

function Average({ a, b }: { a: Outcome; b: Outcome }) {
  const t = useTranslations("report");
  const { signed } = useLabels();
  const text = (metric: Metric, digits: number) => {
    const { mean, low, high } = meanDifference(a.others, b.others, metric);
    return t("interval", { mean: signed(mean, digits), low: signed(low, digits), high: signed(high, digits) });
  };
  return (
    <>
      <span className="tabular-nums">{t("difference", { value: text("infected", 0) })}</span>
      <span className="block text-ink-2 tabular-nums">{t("deathsToo", { value: text("deaths", 1) })}</span>
    </>
  );
}

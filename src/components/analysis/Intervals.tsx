"use client";

import { useRef } from "react";
import { useTranslations } from "use-intl";
import { METRICS, spreadOf, type Metric, type Row } from "@/engine/montecarlo";
import type { PlanId } from "@/engine/types";
import { useLabels } from "@/lib/labels";
import { useSize } from "../useSize";

/** Plan A is a filled circle, plan B an open square, so the pair works without color. */
export function PlanMark({ plan, x, y }: { plan: PlanId; x: number; y: number }) {
  return plan === "A" ? (
    <circle cx={x} cy={y} r={6.5} fill="var(--color-plan-a)" stroke="var(--color-paper)" strokeWidth={2} />
  ) : (
    <rect x={x - 5.5} y={y - 5.5} width={11} height={11} fill="var(--color-paper)" stroke="var(--color-plan-b)" strokeWidth={3} />
  );
}

export const PLAN_COLOR: Record<PlanId, string> = { A: "var(--color-plan-a)", B: "var(--color-plan-b)" };

export function PlanKey() {
  const t = useTranslations("plan");
  return (
    <ul className="flex gap-5 font-semibold">
      {(["A", "B"] as PlanId[]).map((plan) => (
        <li key={plan} className="flex items-center gap-2">
          <svg width={30} height={16} aria-hidden>
            <line x1={0} x2={30} y1={8} y2={8} stroke={PLAN_COLOR[plan]} strokeWidth={plan === "A" ? 5 : 3} />
            <PlanMark plan={plan} x={15} y={8} />
          </svg>
          {t(plan)}
        </li>
      ))}
    </ul>
  );
}

export function Intervals({ rows }: { rows: Record<PlanId, Row[]> }) {
  const t = useTranslations("metric");
  return (
    <div className="mt-4">
      {METRICS.map((metric) => (
        <div key={metric} className="grid grid-cols-[13rem_1fr] items-center gap-5 border-t border-line py-3 max-sm:grid-cols-1 max-sm:gap-1">
          <h3 className="text-base">{t(metric)}</h3>
          <IntervalPair metric={metric} rows={rows} />
        </div>
      ))}
    </div>
  );
}

const ROW = 34;

function IntervalPair({ metric, rows }: { metric: Metric; rows: Record<PlanId, Row[]> }) {
  const box = useRef<HTMLDivElement>(null);
  const { width } = useSize(box);
  const { number } = useLabels();
  const spreads = (["A", "B"] as PlanId[]).map((plan) => ({ plan, ...spreadOf(rows[plan].map((r) => r[metric])) }));
  const top = Math.max(1, ...spreads.map((s) => s.high));
  const x = (v: number) => 8 + (v / top) * Math.max(0, width - 40);
  return (
    <div ref={box} style={{ height: ROW * 2 + 2 }}>
      {width > 0 && (
        <svg width={width} height={ROW * 2 + 2} aria-hidden>
          <line x1={8} x2={8} y1={2} y2={ROW * 2} stroke="var(--color-line)" />
          {spreads.map(({ plan, low, q1, median, q3, high }, i) => {
            const y = ROW * i + 26;
            return (
              <g key={plan} stroke={PLAN_COLOR[plan]}>
                <line x1={x(low)} x2={x(high)} y1={y} y2={y} strokeWidth={2} />
                <line x1={x(q1)} x2={x(q3)} y1={y} y2={y} strokeWidth={7} />
                <PlanMark plan={plan} x={x(median)} y={y} />
                <text x={x(median)} y={y - 11} textAnchor={x(median) < 24 ? "start" : "middle"} stroke="none" fill="var(--color-ink)" className="text-sm font-bold">
                  {number(median)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

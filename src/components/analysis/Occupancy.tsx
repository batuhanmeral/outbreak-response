"use client";

import { useMemo, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { HORIZON } from "@/engine/catalog";
import { occupancy, type Row, type Spread } from "@/engine/montecarlo";
import type { PlanId } from "@/engine/types";
import { useLabels } from "@/lib/labels";
import { useSize } from "../useSize";
import { PLAN_COLOR } from "./Intervals";

const HEIGHT = 210;
const BASE = HEIGHT - 22;
const LEFT = 36;

/** One panel per plan with a shared scale. Two overlapping areas would be hard to read in grey. */
export function Occupancy({ rows, beds }: { rows: Record<PlanId, Row[]>; beds: number }) {
  const t = useTranslations("analysis");
  const A = useMemo(() => occupancy(rows.A), [rows.A]);
  const B = useMemo(() => occupancy(rows.B), [rows.B]);
  const top = Math.max(beds * 1.25, 5, ...A.map((s) => s.high), ...B.map((s) => s.high));
  return (
    <section className="mt-10">
      <h2 className="text-xl">{t("occupancy")}</h2>
      <p className="text-ink-2">
        {t("occupancyHint")} {t("extra")}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-8 max-md:grid-cols-1">
        <Panel plan="A" days={A} top={top} beds={beds} />
        <Panel plan="B" days={B} top={top} beds={beds} />
      </div>
    </section>
  );
}

function Panel({ plan, days, top, beds }: { plan: PlanId; days: Spread[]; top: number; beds: number }) {
  const t = useTranslations();
  const { number } = useLabels();
  const box = useRef<HTMLDivElement>(null);
  const { width } = useSize(box);
  const [day, setDay] = useState<number | null>(null);
  const x = (d: number) => LEFT + (d / HORIZON) * Math.max(0, width - LEFT - 8);
  const y = (v: number) => BASE - (v / top) * (BASE - 10);
  const path = (of: (s: Spread) => number) => days.map((s, d) => `${x(d).toFixed(1)},${y(of(s)).toFixed(1)}`);
  const color = PLAN_COLOR[plan];
  const peak = days.reduce((best, s, d) => (s.median > days[best]!.median ? d : best), 0);
  const shown = day ?? peak;
  const at = days[shown]!;
  return (
    <figure>
      <figcaption className="font-bold">{t(`plan.${plan}`)}</figcaption>
      <div ref={box} style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            aria-hidden
            className="text-xs"
            onPointerMove={(e) => {
              const left = e.currentTarget.getBoundingClientRect().left;
              setDay(Math.min(HORIZON, Math.max(0, Math.round(((e.clientX - left - LEFT) / (width - LEFT - 8)) * HORIZON))));
            }}
            onPointerLeave={() => setDay(null)}
          >
            {[0, top / 2, top].map((v) => (
              <g key={v}>
                <line x1={LEFT} x2={width} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
                <text x={LEFT - 6} y={y(v) + 4} textAnchor="end" fill="var(--color-ink-2)">
                  {number(v)}
                </text>
              </g>
            ))}
            <polygon points={[...path((s) => s.high), ...path((s) => s.low).reverse()].join(" ")} fill={color} opacity={0.2} />
            <polyline points={path((s) => s.median).join(" ")} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
            <line x1={LEFT} x2={width} y1={y(beds)} y2={y(beds)} stroke="var(--color-ink-2)" strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={width - 4} y={y(beds) - 5} textAnchor="end" fill="var(--color-ink-2)">
              {t("analysis.capacity", { count: beds })}
            </text>
            {[60, 120, 180].map((d) => (
              <text key={d} x={x(d)} y={HEIGHT - 5} textAnchor={d === HORIZON ? "end" : "middle"} fill="var(--color-ink-2)">
                {d}
              </text>
            ))}
            <text x={LEFT} y={HEIGHT - 5} fill="var(--color-ink-2)">
              {t("analysis.dayAxis")}
            </text>
            {day !== null && <line x1={x(day)} x2={x(day)} y1={8} y2={BASE} stroke="var(--color-ink)" />}
          </svg>
        )}
      </div>
      <p className="text-sm text-ink-2 tabular-nums">
        {t("analysis.at", { day: shown, plan: t(`plan.${plan}`), median: number(at.median), low: number(at.low), high: number(at.high) })}
      </p>
    </figure>
  );
}

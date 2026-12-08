"use client";

import { useRef } from "react";
import { useTranslations } from "use-intl";
import { HORIZON } from "@/engine/catalog";
import { MEASURES } from "@/engine/types";
import { currentFrame, type Recording } from "@/lib/exercise";
import { useLabels } from "@/lib/labels";
import { useApp } from "@/store/app";
import { useSize } from "../useSize";

const PLOT = 84;
const LANE = 17;
/** Results still arrive for days this recent. */
const INCOMPLETE = 4;

/** A round number that the curve fits under. */
function ceiling(value: number): number {
  const steps = [4, 10, 20, 40, 60, 80, 100, 150, 200, 300, 400, 600];
  return steps.find((s) => s >= value) ?? Math.ceil(value / 500) * 500;
}

/** The epidemic curve is the time axis: dragging over it moves through the days. */
export function Timeline({ recording }: { recording: Recording }) {
  const t = useTranslations();
  const { number } = useLabels();
  const official = useApp((s) => s.official);
  const seek = useApp((s) => s.seek);
  const box = useRef<HTMLDivElement>(null);
  const { width } = useSize(box);
  const { days, day: today } = currentFrame(recording);

  const left = width < 560 ? 34 : 132;
  const x = (day: number) => left + (day / HORIZON) * (width - left - 10);
  const top = ceiling(Math.max(4, ...days.map((d, i) => Math.max(d.reported, official || i === 0 ? 0 : d.infected))));
  const y = (value: number) => PLOT - (Math.min(value, top) / top) * (PLOT - 10);
  const bar = Math.max(1.5, (width - left) / HORIZON - 1.5);

  const lanes = MEASURES.flatMap((measure, m) => {
    const spans: [number, number][] = [];
    days.forEach(({ levels }, day) => {
      if (levels[m] === 0) return;
      const last = spans.at(-1);
      if (last && last[1] === day - 1) last[1] = day;
      else spans.push([day, day]);
    });
    return spans.length > 0 ? [{ measure, spans }] : [];
  });
  const bottom = PLOT + 6 + lanes.length * LANE;
  const height = bottom + 18;
  const line = days.map((d, i) => `${x(i).toFixed(1)},${y(i === 0 ? 0 : d.infected).toFixed(1)}`).join(" ");

  return (
    <div ref={box} className="relative" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden className="block text-xs">
          {[0, top / 2, top].map((v) => (
            <g key={v}>
              <line x1={left} x2={width} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
              <text x={left - 8} y={y(v) + 4} textAnchor="end" fill="var(--color-ink-2)" className="tabular-nums">
                {number(v, 1)}
              </text>
            </g>
          ))}
          {!official && (
            <>
              <polygon points={`${x(0)},${PLOT} ${line} ${x(today)},${PLOT}`} fill="var(--color-infectious)" opacity={0.16} />
              <polyline points={line} fill="none" stroke="var(--color-infectious)" strokeWidth={2} strokeLinejoin="round" />
            </>
          )}
          {days.map(
            (d, i) =>
              d.reported > 0 && (
                <rect
                  key={i}
                  x={x(i) - bar / 2}
                  y={y(d.reported)}
                  width={bar}
                  height={PLOT - y(d.reported)}
                  fill="var(--color-ink)"
                  opacity={today - i < INCOMPLETE ? 0.45 : 0.9}
                />
              ),
          )}
          {lanes.map(({ measure, spans }, row) => {
            const at = PLOT + 6 + row * LANE;
            return (
              <g key={measure}>
                {spans.map(([from, to]) => (
                  <rect key={from} x={x(from)} y={at + 3} width={Math.max(3, x(to + 1) - x(from) - 1)} height={LANE - 6} rx={3} fill="var(--color-building)" />
                ))}
                {/* Without room on the left, the name goes over the bars. */}
                <text
                  x={left > 100 ? left - 8 : left + 3}
                  y={at + 12}
                  textAnchor={left > 100 ? "end" : "start"}
                  fill={left > 100 ? "var(--color-ink-2)" : "var(--color-ink)"}
                >
                  {t(`measure.${measure}.name`)}
                </text>
              </g>
            );
          })}
          {[30, 60, 90, 120, 150, 180].map((day) => (
            <text key={day} x={x(day)} y={height - 3} textAnchor={day === HORIZON ? "end" : "middle"} fill="var(--color-ink-2)" className="tabular-nums">
              {day}
            </text>
          ))}
          <line x1={x(today)} x2={x(today)} y1={4} y2={bottom} stroke="var(--color-ink)" strokeWidth={2} />
          <circle cx={x(today)} cy={6} r={5} fill="var(--color-ink)" />
        </svg>
      )}
      <input
        type="range"
        className="scrubber rounded-sm"
        style={{ left, top: 0, width: Math.max(0, width - left - 10), height }}
        min={0}
        max={HORIZON}
        value={today}
        aria-label={t("outbreak.scrub")}
        aria-valuetext={t("outbreak.day", { day: today })}
        onChange={(e) => seek(Number(e.target.value))}
      />
    </div>
  );
}

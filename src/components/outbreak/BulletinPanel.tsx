"use client";

import { useTranslations } from "use-intl";
import { levelsOf } from "@/engine/scenario";
import { affords, chosenLevel, isOver, M } from "@/engine/simulation";
import { MEASURES, type Measure, type SimState } from "@/engine/types";
import { currentFrame, type Recording } from "@/lib/exercise";
import { useLabels } from "@/lib/labels";
import { bulletin } from "@/lib/sight";
import { useApp } from "@/store/app";
import { PlanTabs } from "../build/PlanTabs";

export function BulletinPanel({ recording }: { recording: Recording }) {
  const t = useTranslations("outbreak");
  const { number } = useLabels();
  const official = useApp((s) => s.official);
  const state = currentFrame(recording);
  const { budget, tolerance } = recording.scenario;
  const b = bulletin(recording.model, state, official);

  const rows: [string, string][] = [
    [t("reportedToday"), number(b.reportedToday)],
    [t("lastWeek"), number(b.lastWeek)],
    [t("reportedTotal"), number(b.reportedTotal)],
    [t("pending"), number(b.pending)],
  ];
  if (b.truth) {
    rows.push([t("infected"), number(b.truth.infected)], [t("ill"), number(b.truth.ill)], [t("waiting"), number(b.truth.waiting)]);
  }
  rows.push([t(official ? "deathsKnown" : "deaths"), number(b.deaths)]);
  return (
    <div className="p-5">
      <PlanTabs />
      <h2 className="mt-5 text-2xl">{t("title", { day: state.day })}</h2>
      <p className="text-ink-2">{t(official ? "officialNote" : "truthNote")}</p>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-ink-2">{label}</dt>
            <dd className="text-right font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 space-y-3">
        <Meter label={t(official ? "bedsKnown" : "beds")} value={b.hospital} max={b.beds} disease />
        <Meter label={t("money")} value={state.money} max={budget} />
        <Meter label={t("social")} value={state.social} max={tolerance} />
      </div>
      <h3 className="mt-6 text-lg">{t("measures")}</h3>
      <p className="hint">{t("measuresHint")}</p>
      <ul className="mt-2">
        {MEASURES.map((measure) => (
          <MeasureSwitch key={measure} measure={measure} recording={recording} state={state} />
        ))}
      </ul>
    </div>
  );
}

function Meter({ label, value, max, disease = false }: { label: string; value: number; max: number; disease?: boolean }) {
  const t = useTranslations("outbreak");
  const { number } = useLabels();
  const color = disease ? "var(--color-infectious)" : "var(--color-ink)";
  return (
    <div>
      <div className="flex justify-between gap-3">
        <span className="text-ink-2">{label}</span>
        <span className="font-bold tabular-nums">{t("of", { part: number(value), whole: number(max) })}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full" style={{ background: `color-mix(in oklab, ${color} 22%, var(--color-paper))` }}>
        <div className="h-full rounded-full" style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : value > 0 ? 100 : 0}%`, background: color }} />
      </div>
    </div>
  );
}

function MeasureSwitch({ measure, recording, state }: { measure: Measure; recording: Recording; state: SimState }) {
  const t = useTranslations();
  const labels = useLabels();
  const decide = useApp((s) => s.decide);
  const m = M[measure];
  const level = state.levels[m]!;
  const chosen = chosenLevel(state, measure);
  const entry = state.manual[m]! < 0 ? recording.model.plan.find((e) => e.measure === measure) : undefined;
  const locked = state.locked[m]!;
  const name = t(`measure.${measure}.name`);
  const population = recording.scenario.town.population;
  /** The size on now, or the one it would come back with. */
  const usual = chosen || level || (recording.model.plan.find((e) => e.measure === measure)?.level ?? 1);

  const status = () => {
    if (locked) {
      const stop = state.log.findLast((e) => e.kind === "stop" && e.measure === measure);
      return t(stop?.by === "social" ? "outbreak.stoppedSocial" : "outbreak.stoppedMoney");
    }
    if (chosen > 0 && level === 0) return t("outbreak.tomorrow");
    if (chosen === 0 && level > 0) return t("outbreak.endsTomorrow");
    if (level > 0) return t("outbreak.on", { day: state.startedAt[m]! });
    if (entry && state.startedAt[m]! < 0) {
      return entry.start.kind === "day" ? t("outbreak.waitingDay", { day: entry.start.day }) : t("outbreak.waitingCases", { count: entry.start.count });
    }
    return t("outbreak.off");
  };
  return (
    <li className="border-b border-line py-2">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <span id={`m-${measure}`} className="font-semibold">
            {name}
          </span>
          <span className="hint block">{status()}</span>
        </div>
        {levelsOf(measure) > 1 && !locked && (
          <select
            className="field w-auto"
            aria-label={`${name}, ${t("plan.level")}`}
            value={usual}
            disabled={isOver(state) || chosen === 0}
            onChange={(e) => decide({ measure, level: Number(e.target.value) })}
          >
            {Array.from({ length: levelsOf(measure) }, (_, i) => (
              <option key={i} value={i + 1} disabled={i + 1 > level && !affords(recording.model, state, measure, i + 1)}>
                {labels.size(measure, i + 1, population)}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          role="switch"
          className="switch"
          aria-checked={chosen > 0}
          aria-labelledby={`m-${measure}`}
          disabled={locked || isOver(state)}
          onClick={() => decide({ measure, level: chosen > 0 ? 0 : usual })}
        />
      </div>
    </li>
  );
}

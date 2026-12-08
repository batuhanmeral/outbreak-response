"use client";

import { useId } from "react";
import { useTranslations } from "use-intl";
import { HORIZON } from "@/engine/catalog";
import { LIMITS, levelsOf } from "@/engine/scenario";
import { dailyCost, setupCost } from "@/engine/simulation";
import { MEASURES, type Measure, type PlanEntry } from "@/engine/types";
import { useLabels } from "@/lib/labels";
import { useApp } from "@/store/app";
import { NumberField } from "./NumberField";
import { PlanTabs } from "./PlanTabs";

const newEntry = (measure: Measure): PlanEntry => ({ measure, level: 1, start: { kind: "day", day: 1 }, duration: null });

export function PlanPanel() {
  const t = useTranslations();
  const plan = useApp((s) => s.plan);
  const scenario = useApp((s) => s.scenario);
  const { copyPlan, setView, edit } = useApp.getState();
  const entries = scenario.plans[plan];
  const other = plan === "A" ? "B" : "A";
  return (
    <div className="p-5">
      <h2 className="text-xl">{t("plan.title")}</h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="budget">{t("plan.money")}</label>
          <NumberField id="budget" {...LIMITS.budget} value={scenario.budget} onChange={(budget) => edit((s) => ({ ...s, budget }), "budget")} />
        </div>
        <div>
          <label htmlFor="tolerance">{t("plan.social")}</label>
          <NumberField
            id="tolerance"
            {...LIMITS.tolerance}
            value={scenario.tolerance}
            onChange={(tolerance) => edit((s) => ({ ...s, tolerance }), "tolerance")}
          />
        </div>
      </div>
      <p className="hint mt-2">{t("plan.limitsHint")}</p>
      <div className="mt-4">
        <PlanTabs />
      </div>
      <Totals entries={entries} />
      <ul className="mt-2">
        {MEASURES.map((measure) => (
          <MeasureRow key={measure} measure={measure} entry={entries.find((e) => e.measure === measure)} />
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" className="btn btn-main" onClick={() => setView("outbreak")}>
          {t("plan.run", { plan: t(`plan.${plan}`) })}
        </button>
        <button type="button" className="btn btn-quiet" onClick={copyPlan}>
          {t("plan.copy", { plan: t(`plan.${other}`) })}
        </button>
      </div>
    </div>
  );
}

function Totals({ entries }: { entries: PlanEntry[] }) {
  const t = useTranslations("plan");
  const { number } = useLabels();
  const { budget, tolerance, town } = useApp((s) => s.scenario);
  if (entries.length === 0) return <p className="mt-3 text-ink-2">{t("empty")}</p>;
  let [money, social, setup] = [0, 0, 0];
  for (const { measure, level } of entries) {
    const cost = dailyCost(measure, level, town.population);
    money += cost.money;
    social += cost.social;
    setup += setupCost(measure, level);
  }
  const days = (left: number, daily: number) => Math.max(0, Math.floor(left / daily + 1e-9));
  const [forMoney, forSocial] = [days(budget - setup, money), days(tolerance, social)];
  const lasts =
    forMoney < HORIZON && forSocial < HORIZON
      ? t("lasts", { money: forMoney, social: forSocial })
      : forMoney < HORIZON
        ? t("lastsMoney", { money: forMoney })
        : forSocial < HORIZON
          ? t("lastsSocial", { social: forSocial })
          : null;
  return (
    <p className="mt-3">
      {t("daily", { money: number(money, 1), social: number(social, 1) })}. {lasts}
    </p>
  );
}

function MeasureRow({ measure, entry }: { measure: Measure; entry: PlanEntry | undefined }) {
  const t = useTranslations();
  const labels = useLabels();
  const id = useId();
  const population = useApp((s) => s.scenario.town.population);
  const { setEntry, removeEntry } = useApp.getState();
  const level = entry?.level ?? 1;
  const cost = dailyCost(measure, level, population);
  const setup = setupCost(measure, level);
  const name = t(`measure.${measure}.name`);
  return (
    <li className="border-b border-line py-3">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <h3 id={id} className="text-base">
            {name}
          </h3>
          <p className="text-ink-2">{t(`measure.${measure}.about`)}</p>
          <p className="hint">
            {t("plan.cost", { money: labels.number(cost.money, 1), social: labels.number(cost.social, 1) })}
            {setup > 0 && `, ${t("plan.setup", { money: labels.number(setup) })}`}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          className="switch mt-0.5"
          aria-checked={!!entry}
          aria-labelledby={id}
          onClick={() => (entry ? removeEntry(measure) : setEntry(newEntry(measure)))}
        />
      </div>
      {entry && <EntryFields entry={entry} name={name} />}
    </li>
  );
}

function EntryFields({ entry, name }: { entry: PlanEntry; name: string }) {
  const t = useTranslations("plan");
  const { size } = useLabels();
  const id = useId();
  const population = useApp((s) => s.scenario.town.population);
  const setEntry = useApp((s) => s.setEntry);
  const { measure, level, start, duration } = entry;
  return (
    <div role="group" aria-label={name} className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
      {levelsOf(measure) > 1 && (
        <div className="col-span-2">
          <label htmlFor={`${id}l`}>{t("level")}</label>
          <select id={`${id}l`} className="field" value={level} onChange={(e) => setEntry({ ...entry, level: Number(e.target.value) })}>
            {Array.from({ length: levelsOf(measure) }, (_, i) => (
              <option key={i} value={i + 1}>
                {size(measure, i + 1, population)}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor={`${id}s`}>{t("start")}</label>
        <select
          id={`${id}s`}
          className="field"
          value={start.kind}
          onChange={(e) => setEntry({ ...entry, start: e.target.value === "day" ? { kind: "day", day: 1 } : { kind: "cases", count: 10 } })}
        >
          <option value="day">{t("byDay")}</option>
          <option value="cases">{t("byCases")}</option>
        </select>
      </div>
      <div>
        <label htmlFor={`${id}v`}>{start.kind === "day" ? t("day") : t("cases")}</label>
        {start.kind === "day" ? (
          <NumberField key="day" id={`${id}v`} min={1} max={HORIZON} value={start.day} onChange={(day) => setEntry({ ...entry, start: { kind: "day", day } })} />
        ) : (
          <NumberField
            key="cases"
            id={`${id}v`}
            {...LIMITS.threshold}
            value={start.count}
            onChange={(count) => setEntry({ ...entry, start: { kind: "cases", count } })}
          />
        )}
      </div>
      <label className="flex items-center gap-2 self-end pb-1.5">
        <input type="checkbox" className="size-4" checked={duration === null} onChange={(e) => setEntry({ ...entry, duration: e.target.checked ? null : 28 })} />
        {t("untilEnd")}
      </label>
      {duration !== null && (
        <div>
          <label htmlFor={`${id}d`}>{t("duration")}</label>
          <NumberField id={`${id}d`} min={1} max={HORIZON} value={duration} onChange={(days) => setEntry({ ...entry, duration: days })} />
        </div>
      )}
    </div>
  );
}

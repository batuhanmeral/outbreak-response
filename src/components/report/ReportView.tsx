"use client";

import { useMemo } from "react";
import { useTranslations } from "use-intl";
import { HORIZON } from "@/engine/catalog";
import { totalInfected } from "@/engine/simulation";
import { chains, turningPoints, type Chains, type TurningPoint } from "@/engine/story";
import { LAYERS, type SimState } from "@/engine/types";
import { moveTo, type Recording } from "@/lib/exercise";
import { useLabels } from "@/lib/labels";
import { useApp } from "@/store/app";
import { PlanTabs } from "../build/PlanTabs";
import { TownMap } from "../map/TownMap";
import { Contributions } from "./Contributions";

export function ReportView() {
  const t = useTranslations("report");
  const recording = useApp((s) => s.recording);
  const revealed = useApp((s) => s.revealed);
  const { reveal, setView } = useApp.getState();
  if (!recording) return null;
  if (!revealed) {
    return (
      <div className="mx-auto max-w-xl px-6 py-20">
        <h2 className="text-2xl">{t("gateTitle")}</h2>
        <p className="mt-2 text-base text-ink-2">{t("gate")}</p>
        <div className="mt-5 flex gap-2">
          <button type="button" className="btn btn-main" onClick={reveal}>
            {t("open")}
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setView("outbreak")}>
            {t("return")}
          </button>
        </div>
      </div>
    );
  }
  return <Report recording={recording} />;
}

function Report({ recording }: { recording: Recording }) {
  const t = useTranslations();
  const { number, percent } = useLabels();
  const end = useMemo(() => moveTo(recording, HORIZON).frames.at(-1)!, [recording]);
  const story = useMemo(() => chains(end), [end]);
  const points = useMemo(() => turningPoints(end), [end]);
  const infected = totalInfected(end);
  const reported = end.days.reduce((sum, d) => sum + d.reported, 0);
  return (
    <div className="mx-auto max-w-5xl px-6 py-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl">{t("report.title", { plan: t(`plan.${recording.plan}`), seed: String(recording.seed) })}</h2>
        <div className="w-64">
          <PlanTabs />
        </div>
      </div>
      <p className="mt-3 max-w-3xl text-xl font-bold">
        {t("report.summary", {
          days: HORIZON,
          infected: number(infected),
          deaths: number(end.days.at(-1)!.deaths),
          reported: number(reported),
          share: percent(infected === 0 ? 0 : reported / infected),
        })}
      </p>
      <Points points={points} />
      <ChainSection recording={recording} end={end} story={story} />
      <Contributions recording={recording} end={end} />
    </div>
  );
}

function Points({ points }: { points: TurningPoint[] }) {
  const t = useTranslations("report");
  const measures = useTranslations("measure");
  const { number } = useLabels();
  const { seek, setView } = useApp.getState();
  const text = (p: TurningPoint): string => {
    switch (p.kind) {
      case "firstReport":
      case "spreader":
        return t(`point.${p.kind}`, { count: number(p.infected) });
      case "peak":
        return t("point.peak", { count: number(p.perDay) });
      case "hospitalFull":
        return t("point.hospitalFull", { count: number(p.waiting) });
      case "lastInfection":
        return t("point.lastInfection", { count: number(p.total) });
      case "measure": {
        const key = p.entry.kind === "start" ? (p.entry.by === "plan" ? "startPlan" : "startPlayer") : p.entry.by;
        return t(`point.${key}`, { measure: measures(`${p.entry.measure}.name`) });
      }
      default:
        return t(`point.${p.kind}`);
    }
  };
  return (
    <section className="mt-10">
      <h2 className="text-xl">{t("points")}</h2>
      <ol className="mt-3">
        {points.map((p, i) => (
          <li key={i} className="grid grid-cols-[5.5rem_1fr] items-baseline gap-3 border-b border-line py-1.5">
            <button
              type="button"
              className="text-left font-bold tabular-nums underline decoration-line underline-offset-4 hover:decoration-ink"
              aria-label={t("goTo", { day: p.day })}
              onClick={() => {
                setView("outbreak");
                seek(p.day);
              }}
            >
              {t("step", { day: p.day })}
            </button>
            <span className={p.kind === "measure" ? "text-ink-2" : ""}>{text(p)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ChainSection({ recording, end, story }: { recording: Recording; end: SimState; story: Chains }) {
  const t = useTranslations();
  const { number, percent, role } = useLabels();
  const { town } = recording.model;
  const passed = LAYERS.reduce((sum, l) => sum + story.layers[l], 0);
  const longest = useMemo(() => story.longest.map((l) => l.person), [story]);
  if (passed === 0) {
    return (
      <section className="mt-10">
        <h2 className="text-xl">{t("report.chains")}</h2>
        <p className="mt-2">{t("report.none")}</p>
      </section>
    );
  }
  const most = Math.max(...LAYERS.map((l) => story.layers[l]));
  return (
    <section className="mt-12">
      <h2 className="text-xl">{t("report.chains")}</h2>
      <p className="mt-1 max-w-3xl">
        {t("report.topTenth", { share: percent(story.topTenth), deadEnds: percent(story.deadEnds) })} {t("report.unseen", { share: percent(story.unseen) })}
      </p>
      <div className="mt-6 grid grid-cols-2 gap-10 max-md:grid-cols-1">
        <div>
          <h3 className="text-base">{t("report.layers")}</h3>
          <dl className="mt-2 space-y-2">
            {LAYERS.map((layer) => (
              <div key={layer}>
                <div className="flex justify-between gap-3">
                  <dt>{t(`layerName.${layer}`)}</dt>
                  <dd className="text-ink-2 tabular-nums">
                    {t("report.layerShare", { count: number(story.layers[layer]), share: percent(story.layers[layer] / passed) })}
                  </dd>
                </div>
                <div className="mt-0.5 h-2.5 rounded-r-[4px] bg-infectious" style={{ width: `${(story.layers[layer] / most) * 100}%` }} />
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h3 className="text-base">{t("report.spreaders")}</h3>
          <table className="data-table mt-1">
            <thead>
              <tr>
                <th scope="col">{t("report.who")}</th>
                <th scope="col" className="num">
                  {t("report.when")}
                </th>
                <th scope="col" className="num">
                  {t("report.infected")}
                </th>
                <th scope="col">{t("report.known")}</th>
              </tr>
            </thead>
            <tbody>
              {story.spreaders.map((s) => (
                <tr key={s.person}>
                  <th scope="row">{role(town, s.person)}</th>
                  <td className="num">{s.day}</td>
                  <td className="num">{s.infected}</td>
                  <td>{s.reportedAt === null ? t("report.no") : t("report.yes", { day: s.reportedAt })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <h3 className="mt-8 text-base">{t("report.longest")}</h3>
      <p className="text-ink-2">{t("report.longestHint", { count: story.longest.length })}</p>
      <div className="mt-3 grid grid-cols-[1fr_17rem] gap-6 max-md:grid-cols-1">
        <div className="h-96 max-md:h-64">
          <TownMap town={town} places={recording.scenario.town.places} state={end} chain={longest} label={t("report.longest")} />
        </div>
        <ol className="h-96 overflow-y-auto border-l-2 border-infectious pl-4 max-md:h-auto" tabIndex={0} aria-label={t("report.longest")}>
          {story.longest.map((link, i) => (
            <li key={link.person} className="pb-2">
              <span className="font-bold tabular-nums">{t("report.step", { day: link.day })}</span>, {role(town, link.person)}
              <span className="block text-ink-2">{i === 0 ? t("report.stepFirst") : t(`layerName.${link.layer}`)}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

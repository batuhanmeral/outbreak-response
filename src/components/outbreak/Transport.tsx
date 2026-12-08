"use client";

import { useEffect } from "react";
import { useTranslations } from "use-intl";
import { HORIZON } from "@/engine/catalog";
import type { Recording } from "@/lib/exercise";
import { randomSeed, useApp } from "@/store/app";
import { Icon } from "../icons";
import { Timeline } from "./Timeline";

const SPEEDS = [2, 5, 10, 20];

export function Transport({ recording }: { recording: Recording }) {
  const t = useTranslations("outbreak");
  const playing = useApp((s) => s.playing);
  const speed = useApp((s) => s.speed);
  const official = useApp((s) => s.official);
  const { setPlaying, setSpeed, setOfficial, seek, advance, startOutbreak } = useApp.getState();
  const { cursor } = recording;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(advance, 1000 / speed);
    return () => clearTimeout(timer);
  }, [playing, cursor, speed, advance]);

  const over = cursor >= HORIZON;
  const step = (label: string, icon: "restart" | "back" | "forward" | "end", day: number, off: boolean) => (
    <button type="button" className="btn btn-quiet w-8 px-0" aria-label={label} title={label} disabled={off} onClick={() => seek(day)}>
      <Icon name={icon} />
    </button>
  );
  return (
    <section aria-label={t("curve")} className="border-t border-line bg-paper px-5 pt-3 pb-2">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1">
          <button type="button" className="btn btn-main mr-1 min-w-24" onClick={() => setPlaying(!playing)}>
            <Icon name={playing ? "pause" : "play"} />
            {t(playing ? "pause" : "play")}
          </button>
          {step(t("restart"), "restart", 0, cursor === 0)}
          {step(t("back"), "back", cursor - 1, cursor === 0)}
          {step(t("forward"), "forward", cursor + 1, over)}
          {step(t("end"), "end", HORIZON, over)}
        </div>
        <strong className="min-w-16 text-lg tabular-nums">{t("day", { day: cursor })}</strong>
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" className="size-4" checked={official} onChange={(e) => setOfficial(e.target.checked)} />
          {t("official")}
        </label>
        <label className="flex items-center gap-2 text-ink-2">
          {t("speed")}
          <select className="field w-auto" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {t("perSecond", { count: s })}
              </option>
            ))}
          </select>
        </label>
        <BranchPicker />
        <button type="button" className="btn ml-auto" onClick={() => startOutbreak({ seed: randomSeed() })}>
          {t("newOutbreak")}
        </button>
      </div>
      <Timeline recording={recording} />
      <p className="hint">{t(official ? "curveOfficial" : "curveTruth")}</p>
    </section>
  );
}

function BranchPicker() {
  const t = useTranslations("outbreak");
  const branches = useApp((s) => s.branches);
  const openBranch = useApp((s) => s.openBranch);
  if (branches.length === 0) return null;
  return (
    <label className="flex items-center gap-2 text-ink-2">
      {t("branches")}
      <select className="field w-auto" value="" onChange={(e) => openBranch(Number(e.target.value))}>
        <option value="">{t("current")}</option>
        {branches.map((branch, i) => (
          <option key={i} value={i}>
            {t("branch", { day: branch.cursor })}
          </option>
        ))}
      </select>
    </label>
  );
}

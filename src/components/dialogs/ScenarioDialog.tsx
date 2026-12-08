"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { buildPreset, PRESET_IDS } from "@/engine/presets";
import { buildTown } from "@/engine/town";
import { useLabels } from "@/lib/labels";
import { useApp } from "@/store/app";
import { TownMap } from "../map/TownMap";
import { Modal } from "./Modal";

export function ScenarioButton({ name }: { name: string }) {
  const t = useTranslations("menu");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn max-w-60 min-w-0" onClick={() => setOpen(true)} title={t("scenarios")}>
        <span className="truncate">{name}</span>
        <svg viewBox="0 0 12 12" width={10} height={10} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
          <path d="M2 4l4 4 4-4" />
        </svg>
      </button>
      {open && <ScenarioDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function ScenarioDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations();
  const { number } = useLabels();
  const openPreset = useApp((s) => s.openPreset);
  const [presets] = useState(() =>
    PRESET_IDS.map((id) => {
      const scenario = buildPreset(id);
      return { id, scenario, town: buildTown(scenario.town) };
    }),
  );
  return (
    <Modal title={t("scenarios.title")} onClose={onClose} wide>
      <p className="max-w-prose text-ink-2">{t("scenarios.intro")}</p>
      <ul className="mt-4 grid grid-cols-3 gap-6 max-md:grid-cols-1">
        {presets.map(({ id, scenario, town }) => (
          <li key={id}>
            <button
              type="button"
              className="group flex h-full w-full flex-col text-left"
              onClick={() => {
                openPreset(id);
                onClose();
              }}
            >
              <span className="pointer-events-none block h-40 w-full overflow-hidden rounded-md border border-line group-hover:border-ink">
                <TownMap town={town} places={scenario.town.places} label={t(`preset.${id}.name`)} />
              </span>
              <span className="mt-2 text-lg leading-tight font-bold">{t(`preset.${id}.name`)}</span>
              <span className="mt-0.5 text-ink-2">{t(`preset.${id}.about`)}</span>
              <span className="mt-1 text-xs text-ink-2">
                {t("scenarios.people", { count: number(town.size) })}, {t(`profile.${scenario.disease.profile}.name`)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

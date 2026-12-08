"use client";

import { useMemo } from "react";
import { useTranslations } from "use-intl";
import { buildTown } from "@/engine/town";
import { useLabels } from "@/lib/labels";
import { useApp } from "@/store/app";
import { PlaceHandles, PlaceNames } from "../map/Places";
import { TownMap } from "../map/TownMap";

export function BuildMap() {
  const t = useTranslations("town");
  const { number } = useLabels();
  const settings = useApp((s) => s.scenario.town);
  const town = useMemo(() => buildTown(settings), [settings]);
  return (
    <TownMap town={town} places={settings.places} label={t("map", { count: number(town.size) })}>
      {(fit) => (
        <>
          <PlaceNames places={settings.places} fit={fit} />
          <PlaceHandles places={settings.places} fit={fit} />
        </>
      )}
    </TownMap>
  );
}

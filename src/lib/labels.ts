"use client";

import { useLocale, useTranslations } from "use-intl";
import { capacity } from "@/engine/simulation";
import type { Town } from "@/engine/town";
import { roleOf } from "@/engine/story";
import { MEASURE_INFO } from "@/engine/catalog";
import type { Measure, Scenario } from "@/engine/types";
import type { PresetId } from "@/engine/presets";

/** Turns engine ids and numbers into text in the current language. */
export function useLabels() {
  const t = useTranslations();
  const locale = useLocale();
  const number = (value: number, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(Object.is(value, -0) ? 0 : value);
  return {
    number,
    percent: (share: number, digits = 0) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: digits }).format(share),
    /** With a plus sign, for differences. */
    signed: (value: number, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits, signDisplay: "exceptZero" }).format(value),
    scenarioName: ({ name, nameKey }: Pick<Scenario, "name" | "nameKey">) => {
      if (name) return name;
      const key = nameKey as PresetId | undefined;
      return key && t.has(`preset.${key}.name`) ? t(`preset.${key}.name`) : t("town.title");
    },
    /** "24 tests a day", or null for measures without sizes. */
    size(measure: Measure, level: number, population: number): string | null {
      if (measure === "beds") return t("size.beds", { count: number(MEASURE_INFO.beds.sizes![level - 1]!) });
      if (measure !== "test" && measure !== "trace" && measure !== "vaccine") return null;
      return t(`size.${measure}`, { count: number(capacity(measure, level, population)) });
    },
    role: (town: Town, person: number) => t(`person.${roleOf(town, person)}`),
  };
}

export type Labels = ReturnType<typeof useLabels>;

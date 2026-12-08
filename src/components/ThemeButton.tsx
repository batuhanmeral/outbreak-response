"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "use-intl";
import { applyTheme, currentTheme, saveTheme, subscribeTheme, type Theme } from "@/lib/theme";
import { Icon } from "./icons";

export const useTheme = (): Theme => useSyncExternalStore(subscribeTheme, currentTheme, () => "dark" as const);

/** Shows the theme it switches to. */
export function ThemeButton() {
  const t = useTranslations("app");
  const next = useTheme() === "dark" ? "light" : "dark";
  const label = t(next === "light" ? "toLight" : "toDark");
  return (
    <button
      type="button"
      className="btn btn-quiet w-8 px-0"
      aria-label={label}
      title={label}
      onClick={() => {
        applyTheme(next);
        saveTheme(next);
      }}
    >
      <Icon name={next === "light" ? "sun" : "moon"} />
    </button>
  );
}

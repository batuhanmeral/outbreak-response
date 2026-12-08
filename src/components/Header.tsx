"use client";

import { useLocale, useTranslations } from "use-intl";
import { LOCALE_PATH } from "@/i18n/messages";
import { useLabels } from "@/lib/labels";
import { useApp, VIEWS } from "@/store/app";
import { FileButtons } from "./dialogs/FileButtons";
import { ScenarioButton } from "./dialogs/ScenarioDialog";
import { ShareButton } from "./dialogs/ShareDialog";
import { ThemeButton } from "./ThemeButton";

export function Header() {
  const t = useTranslations();
  const other = useLocale() === "tr" ? "en" : "tr";
  const view = useApp((s) => s.view);
  const scenario = useApp((s) => s.scenario);
  const setView = useApp((s) => s.setView);
  const { scenarioName } = useLabels();
  return (
    <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-paper px-5 py-2.5">
      <h1 className="text-xl leading-none">{t("app.name")}</h1>
      <ScenarioButton name={scenarioName(scenario)} />
      <nav aria-label={t("tabs.label")} className="max-xl:order-3 max-xl:w-full">
        <ul className="flex gap-1">
          {VIEWS.map((id) => (
            <li key={id} className="max-sm:flex-1">
              <button
                type="button"
                aria-current={view === id ? "page" : undefined}
                onClick={() => setView(id)}
                className={`w-full rounded-full px-4 py-1.5 text-base font-bold max-sm:px-1 ${view === id ? "bg-ink text-paper" : "text-ink-2 hover:bg-ink/10 hover:text-ink"}`}
              >
                {t(`tabs.${id}`)}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="ml-auto flex flex-wrap items-center gap-1">
        <FileButtons />
        <ShareButton />
        <a className="btn btn-quiet" href={LOCALE_PATH[other]} lang={other} title={t("app.switchLanguage")}>
          {t("app.otherLanguage")}
        </a>
        <ThemeButton />
      </div>
    </header>
  );
}

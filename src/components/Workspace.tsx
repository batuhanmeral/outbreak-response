"use client";

import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { useApp } from "@/store/app";
import { AnalysisView } from "./analysis/AnalysisView";
import { BuildMap } from "./build/BuildMap";
import { PlanPanel } from "./build/PlanPanel";
import { TownPanel } from "./build/TownPanel";
import { AssumptionsButton } from "./dialogs/AssumptionsDialog";
import { Header } from "./Header";
import { Legend } from "./map/Legend";
import { NoticeBar } from "./NoticeBar";
import { BulletinPanel } from "./outbreak/BulletinPanel";
import { OutbreakMap } from "./outbreak/OutbreakMap";
import { Transport } from "./outbreak/Transport";
import { ReportView } from "./report/ReportView";
import { useDocumentSync } from "./useDocumentSync";
import { useShortcuts } from "./useShortcuts";

export function Workspace() {
  const t = useTranslations("app");
  const ready = useApp((s) => s.ready);
  useDocumentSync();
  useShortcuts();

  if (!ready) {
    return (
      <main className="grid min-h-dvh place-content-center gap-1 bg-map p-6 text-center">
        <h1 className="text-2xl">{t("name")}</h1>
        <p className="max-w-md text-base text-ink-2">{t("description")}</p>
        <p className="mt-4 text-ink-2">{t("loading")}</p>
      </main>
    );
  }
  return (
    <>
      <a href="#workspace" className="btn btn-main absolute top-2 left-2 z-50 -translate-y-20 focus:translate-y-0">
        {t("skip")}
      </a>
      <div className="flex h-dvh flex-col max-lg:h-auto max-lg:min-h-dvh">
        <Header />
        <main id="workspace" tabIndex={-1} className="min-h-0 flex-1 outline-none">
          <Screen />
        </main>
        <footer className="flex flex-wrap items-center gap-x-3 border-t border-line bg-paper px-5 py-1.5 text-xs text-ink-2">
          <span>{t("disclaimer")}</span>
          <AssumptionsButton />
        </footer>
      </div>
      <NoticeBar />
    </>
  );
}

function Screen() {
  const view = useApp((s) => s.view);
  const official = useApp((s) => s.official);
  const recording = useApp((s) => s.recording);
  switch (view) {
    case "build":
      return (
        <div className="grid h-full grid-cols-[19rem_minmax(0,1fr)_23rem] max-xl:grid-cols-[16rem_minmax(0,1fr)_20rem] max-lg:flex max-lg:flex-col">
          <Side>
            <TownPanel />
          </Side>
          <div className="min-h-0 min-w-0 bg-map max-lg:order-first max-lg:h-[56vw]">
            <BuildMap />
          </div>
          <Side>
            <PlanPanel />
          </Side>
        </div>
      );
    case "outbreak":
      return (
        recording && (
          <div className="grid h-full grid-cols-[minmax(0,1fr)_22rem] max-xl:grid-cols-[minmax(0,1fr)_19rem] max-lg:flex max-lg:flex-col">
            <div className="flex min-h-0 min-w-0 flex-col">
              <div className="min-h-0 flex-1 bg-map max-lg:h-[56vw] max-lg:flex-none">
                <OutbreakMap recording={recording} />
              </div>
              <Legend official={official} />
              <Transport recording={recording} />
            </div>
            <Side>
              <BulletinPanel recording={recording} />
            </Side>
          </div>
        )
      );
    default:
      return <div className="h-full overflow-y-auto bg-paper">{view === "analysis" ? <AnalysisView /> : <ReportView />}</div>;
  }
}

const Side = ({ children }: { children: ReactNode }) => <div className="min-h-0 overflow-y-auto border-line bg-paper lg:not-last:border-r lg:last:border-l">{children}</div>;

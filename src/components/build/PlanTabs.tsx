"use client";

import { useTranslations } from "use-intl";
import type { PlanId } from "@/engine/types";
import { useApp } from "@/store/app";

/** Switches between the two plans. The mark is the one the charts use. */
export function PlanTabs() {
  const t = useTranslations("plan");
  const plan = useApp((s) => s.plan);
  const setPlan = useApp((s) => s.setPlan);
  return (
    <div className="flex gap-1 rounded-full border border-line p-0.5" role="group" aria-label={t("title")}>
      {(["A", "B"] as PlanId[]).map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={plan === id}
          onClick={() => setPlan(id)}
          className={`flex-1 rounded-full px-4 py-1 font-bold ${plan === id ? "bg-ink text-paper" : "text-ink-2 hover:bg-ink/10"}`}
        >
          {t(id)}
        </button>
      ))}
    </div>
  );
}

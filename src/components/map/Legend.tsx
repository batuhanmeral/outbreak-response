"use client";

import { useTranslations } from "use-intl";
import type { Mark } from "@/lib/sight";

const OFFICIAL: Mark[] = ["unknown", "case", "oldCase", "hospital", "dead"];
const TRUTH: Mark[] = ["unknown", "incubating", "silent", "symptomatic", "hospital", "recovered", "dead"];

export function MarkIcon({ mark }: { mark: Mark }) {
  const red = "var(--color-infectious)";
  return (
    <svg viewBox="0 0 12 12" width={12} height={12} className="shrink-0" aria-hidden>
      {mark === "unknown" && <circle cx={6} cy={6} r={3} fill="var(--color-susceptible)" />}
      {mark === "incubating" && <circle cx={6} cy={6} r={4.4} fill="var(--color-incubating)" />}
      {mark === "silent" && <circle cx={6} cy={6} r={4.4} fill="none" stroke={red} strokeWidth={2.2} />}
      {(mark === "symptomatic" || mark === "case") && <circle cx={6} cy={6} r={5.8} fill={red} />}
      {mark === "hospital" && <rect x={1} y={1} width={10} height={10} fill={red} />}
      {(mark === "recovered" || mark === "oldCase") && <circle cx={6} cy={6} r={3.8} fill="var(--color-recovered)" />}
      {mark === "dead" && <path d="M2 2l8 8M10 2l-8 8" stroke="var(--color-ink)" strokeWidth={2.4} />}
    </svg>
  );
}

export function Legend({ official }: { official: boolean }) {
  const t = useTranslations();
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line bg-paper px-5 py-1.5 text-xs">
      {(official ? OFFICIAL : TRUTH).map((mark) => (
        <li key={mark} className="flex items-center gap-1.5">
          <MarkIcon mark={mark} />
          {official && mark === "unknown" ? t("unknownPerson") : t(`mark.${mark}`)}
        </li>
      ))}
    </ul>
  );
}

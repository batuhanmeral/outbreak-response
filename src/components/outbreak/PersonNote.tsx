"use client";

import { useTranslations } from "use-intl";
import { LAYERS } from "@/engine/types";
import { currentFrame, type Recording } from "@/lib/exercise";
import { useLabels } from "@/lib/labels";
import { isKnown } from "@/lib/sight";

/** Who somebody is, and what is known about the infection. Officials know only the day of the report. */
export function PersonNote({ recording, person, part, official }: { recording: Recording; person: number; part: "who" | "story"; official: boolean }) {
  const t = useTranslations("person");
  const layer = useTranslations("layer");
  const { role } = useLabels();
  const state = currentFrame(recording);
  if (part === "who") return role(recording.model.town, person);

  const reported = isKnown(state, person) ? t("reportedOn", { day: state.reportedAt[person]! }) : t("notReported");
  if (official) return reported;
  const infected = state.infector.reduce((n, by) => n + (by === person ? 1 : 0), 0);
  const source =
    state.infector[person]! < 0 ? t("firstCase") : t("infectedOn", { day: state.exposedAt[person]!, layer: layer(LAYERS[state.layer[person]!]!) });
  return `${source} ${t("passedOn", { count: infected })} ${reported}`;
}

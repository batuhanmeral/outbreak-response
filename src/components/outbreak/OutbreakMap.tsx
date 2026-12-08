"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { M } from "@/engine/simulation";
import { NEVER } from "@/engine/types";
import { currentFrame, type Recording } from "@/lib/exercise";
import { useLabels } from "@/lib/labels";
import { bulletin, isKnown, markOf } from "@/lib/sight";
import { layoutOf } from "@/lib/town-map";
import { useApp } from "@/store/app";
import { personAt } from "../map/draw";
import { MarkIcon } from "../map/Legend";
import { PlaceNames } from "../map/Places";
import { TownMap } from "../map/TownMap";
import { PersonNote } from "./PersonNote";

export function OutbreakMap({ recording }: { recording: Recording }) {
  const t = useTranslations("outbreak");
  const { number } = useLabels();
  const official = useApp((s) => s.official);
  const [person, setPerson] = useState<number | null>(null);
  const state = currentFrame(recording);
  const { model } = recording;
  const { places } = recording.scenario.town;
  const [schoolsClosed, workClosed] = [state.levels[M.closeSchools]! > 0, state.levels[M.closeWork]! > 0];
  const closed = useMemo(() => ({ school: schoolsClosed, work: workClosed }), [schoolsClosed, workClosed]);
  const { reportedTotal, truth } = bulletin(model, state, official);

  // Only people with something to tell: cases, and to officials only reported ones.
  const told = person !== null && person < model.town.size && (official ? isKnown(state, person) : state.exposedAt[person] !== NEVER) ? person : null;
  return (
    <TownMap
      town={model.town}
      places={places}
      state={state}
      official={official}
      closed={closed}
      label={
        truth
          ? t("mapTruth", { day: state.day, infected: number(truth.infected), ill: number(truth.ill) })
          : t("mapOfficial", { day: state.day, known: number(reportedTotal) })
      }
      onPoint={(x, y, fit) => setPerson(personAt(model.town, x, y, Math.max(7, 9 / fit.scale)))}
      onPress={(x, y, fit) => setPerson(personAt(model.town, x, y, Math.max(9, 16 / fit.scale)))}
      onLeave={() => setPerson(null)}
    >
      {(fit) => {
        const { at } = layoutOf(model.town);
        return (
          <>
            <PlaceNames places={places} fit={fit} />
            {told !== null && (
              <div
                className="pointer-events-none absolute z-10 w-52 rounded-md border border-line bg-raised px-3 py-2 text-xs shadow-lg"
                style={{
                  left: Math.min(at[told * 2]! * fit.scale + fit.x + 12, fit.x * 2 + 1200 * fit.scale - 216),
                  top: Math.max(4, at[told * 2 + 1]! * fit.scale + fit.y - 92),
                }}
              >
                <p className="mb-0.5 flex items-center gap-1.5 font-bold">
                  <MarkIcon mark={markOf(state, told, official)} />
                  <PersonNote recording={recording} person={told} part="who" official={official} />
                </p>
                <PersonNote recording={recording} person={told} part="story" official={official} />
              </div>
            )}
          </>
        );
      }}
    </TownMap>
  );
}

"use client";

import { useTranslations } from "use-intl";
import { HOSPITAL, PROFILES, SOURCES } from "@/engine/catalog";
import { LIMITS } from "@/engine/scenario";
import { PLACE_KINDS, PROFILE_IDS } from "@/engine/types";
import { useLabels } from "@/lib/labels";
import { randomSeed, useApp } from "@/store/app";
import { NumberField } from "./NumberField";
import { Slider } from "./Slider";

export function TownPanel() {
  return (
    <div className="space-y-7 p-5">
      <TownSection />
      <DiseaseSection />
    </div>
  );
}

function TownSection() {
  const t = useTranslations();
  const { number, percent } = useLabels();
  const town = useApp((s) => s.scenario.town);
  const { setTown, addPlace, removePlace } = useApp.getState();
  return (
    <section>
      <h2 className="text-xl">{t("town.title")}</h2>
      <div className="mt-3 space-y-4">
        <Slider
          label={t("town.population")}
          {...LIMITS.population}
          step={50}
          value={town.population}
          text={number(town.population)}
          onChange={(population) => setTown({ population }, "population")}
        />
        <Slider
          label={t("town.children")}
          {...LIMITS.children}
          step={0.01}
          value={town.children}
          text={percent(town.children)}
          onChange={(children) => setTown({ children }, "children")}
        />
        <Slider
          label={t("town.seniors")}
          {...LIMITS.seniors}
          step={0.01}
          value={town.seniors}
          text={percent(town.seniors)}
          onChange={(seniors) => setTown({ seniors }, "seniors")}
        />
        <Slider
          label={t("town.householdSize")}
          {...LIMITS.householdSize}
          step={0.1}
          value={town.householdSize}
          text={number(town.householdSize, 1)}
          onChange={(householdSize) => setTown({ householdSize }, "householdSize")}
        />
      </div>
      <h3 className="mt-6 text-lg">{t("town.places")}</h3>
      <ul className="mt-1">
        {PLACE_KINDS.map((kind) => {
          const own = town.places.filter((p) => p.kind === kind);
          return (
            <li key={kind} className="flex items-center gap-2 border-b border-line py-1.5">
              <span className="flex-1">
                {t(`place.${kind}`)}
                {kind === "hospital" && own.length > 0 && (
                  <span className="hint ml-2">{t("town.beds", { count: own.length * HOSPITAL.bedsPerHospital })}</span>
                )}
              </span>
              <button
                type="button"
                className="btn btn-quiet w-8 px-0 text-lg"
                aria-label={t("town.remove", { place: t(`place.${kind}`) })}
                disabled={own.length === 0}
                onClick={() => removePlace(own.at(-1)!.id)}
              >
                {"\u2212"}
              </button>
              <span className="w-5 text-center font-bold tabular-nums">{own.length}</span>
              <button
                type="button"
                className="btn btn-quiet w-8 px-0 text-lg"
                aria-label={t("town.add", { place: t(`place.${kind}`) })}
                disabled={town.places.length >= LIMITS.places}
                onClick={() => addPlace(kind)}
              >
                +
              </button>
            </li>
          );
        })}
      </ul>
      <p className="hint mt-2">{t("town.placesHint")}</p>
    </section>
  );
}

function DiseaseSection() {
  const t = useTranslations();
  const { number, percent } = useLabels();
  const disease = useApp((s) => s.scenario.disease);
  const seed = useApp((s) => s.scenario.seed);
  const { setDisease, setProfile, edit } = useApp.getState();
  const profile = PROFILES[disease.profile];
  const rangeHint = ({ source }: (typeof profile)["r0"]) => (source ? t("disease.range", { source: SOURCES[source].label }) : t("disease.assumed"));
  return (
    <section>
      <h2 className="text-xl">{t("disease.title")}</h2>
      <fieldset className="mt-2">
        <legend className="sr-only">{t("disease.title")}</legend>
        {PROFILE_IDS.map((id) => (
          <label key={id} className="flex gap-3 border-b border-line py-2">
            <input type="radio" name="profile" className="mt-1 size-4 shrink-0" checked={disease.profile === id} onChange={() => setProfile(id)} />
            <span>
              <span className="font-bold">{t(`profile.${id}.name`)}</span>
              <span className="block text-ink-2">{t(`profile.${id}.about`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="mt-4 space-y-4">
        <Slider
          label={t("disease.r0")}
          min={profile.r0.range[0]}
          max={profile.r0.range[1]}
          step={0.1}
          value={disease.r0}
          text={number(disease.r0, 1)}
          hint={rangeHint(profile.r0)}
          onChange={(r0) => setDisease({ r0 }, "r0")}
        />
        <Slider
          label={t("disease.silentShare")}
          min={profile.silentShare.range[0]}
          max={profile.silentShare.range[1]}
          step={0.01}
          value={disease.silentShare}
          text={percent(disease.silentShare)}
          hint={rangeHint(profile.silentShare)}
          onChange={(silentShare) => setDisease({ silentShare }, "silentShare")}
        />
        <Slider
          label={t("disease.firstCases")}
          {...LIMITS.firstCases}
          step={1}
          value={disease.firstCases}
          text={number(disease.firstCases)}
          onChange={(firstCases) => setDisease({ firstCases }, "firstCases")}
        />
        <div>
          <label htmlFor="seed">{t("disease.seed")}</label>
          <div className="mt-1 flex gap-2">
            <NumberField id="seed" min={0} max={LIMITS.seed} value={seed} onChange={(n) => edit((s) => ({ ...s, seed: n }), "seed")} />
            <button type="button" className="btn shrink-0" onClick={() => edit((s) => ({ ...s, seed: randomSeed() }))}>
              {t("disease.newSeed")}
            </button>
          </div>
          <p className="hint mt-1">{t("disease.seedHint")}</p>
        </div>
      </div>
    </section>
  );
}

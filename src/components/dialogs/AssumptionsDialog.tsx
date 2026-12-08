"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { EFFECT, HOSPITAL, PROFILES, SOURCES, type Sourced } from "@/engine/catalog";
import { useLabels } from "@/lib/labels";
import { PROFILE_IDS } from "@/engine/types";
import { Modal } from "./Modal";

export function AssumptionsButton() {
  const t = useTranslations("assumptions");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="font-semibold underline underline-offset-2" onClick={() => setOpen(true)}>
        {t("button")}
      </button>
      {open && <AssumptionsDialog onClose={() => setOpen(false)} />}
    </>
  );
}

const KEYS = ["r0", "incubation", "serialInterval", "silentShare", "silentInfectivity", "dispersion"] as const;
const FATALITY = ["fatality0", "fatality1", "fatality2"] as const;

function AssumptionsDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations();
  return (
    <Modal title={t("assumptions.title")} onClose={onClose} wide>
      <p className="max-w-prose text-base">{t("assumptions.intro")}</p>
      {PROFILE_IDS.map((id) => {
        const p = PROFILES[id];
        return (
          <section key={id} className="mt-6">
            <h3 className="text-lg">{t(`profile.${id}.name`)}</h3>
            <p className="text-ink-2">{t(`profile.${id}.about`)}</p>
            <SourceTable
              rows={[
                ...KEYS.map((key): [string, Sourced, boolean] => [t(`assumptions.${key}`), p[key], key === "silentShare"]),
                ...FATALITY.map((key, age): [string, Sourced, boolean] => [t(`assumptions.${key}`), p.fatality[age]!, true]),
              ]}
            />
          </section>
        );
      })}
      <section className="mt-6">
        <h3 className="text-lg">{t("assumptions.effects")}</h3>
        <SourceTable
          rows={[
            [t("assumptions.mask"), EFFECT.mask, true],
            [t("assumptions.crowding"), HOSPITAL.crowding, false],
            [t("assumptions.contacts"), { value: 13.4, range: [13.4, 13.4], source: "mossong2008" }, false],
          ]}
        />
      </section>
      <section className="mt-6 max-w-prose">
        <h3 className="text-lg">{t("assumptions.pricesTitle")}</h3>
        <p>{t("assumptions.prices")}</p>
        <h3 className="mt-4 text-lg">{t("assumptions.limitsTitle")}</h3>
        <p>{t("assumptions.limits")}</p>
      </section>
    </Modal>
  );
}

/** Label, number, and whether it is a share. */
function SourceTable({ rows }: { rows: [string, Sourced, boolean][] }) {
  const t = useTranslations("assumptions");
  const { number, percent } = useLabels();
  return (
    <div className="overflow-x-auto">
      <table className="data-table mt-1">
        <thead>
          <tr>
            <th scope="col">{t("parameter")}</th>
            <th scope="col" className="num">
              {t("value")}
            </th>
            <th scope="col" className="num">
              {t("range")}
            </th>
            <th scope="col">{t("source")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, { value, range, source }, share]) => {
            const text = (n: number) => (share ? percent(n, n < 0.01 ? 3 : 1) : number(n, 2));
            return (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td className="num">{text(value)}</td>
                <td className="num">{range[0] === range[1] ? "" : `${text(range[0])} - ${text(range[1])}`}</td>
                <td>
                  {source ? (
                    <a className="underline underline-offset-2" href={SOURCES[source].url} target="_blank" rel="noreferrer">
                      {SOURCES[source].label}
                    </a>
                  ) : (
                    t("assumed")
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

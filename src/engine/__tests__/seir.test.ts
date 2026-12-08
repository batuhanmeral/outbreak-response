import { describe, expect, it } from "vitest";
import { PROFILES, type Profile } from "../catalog";
import { smooth } from "../story";
import { deriveSeed, roundRandomly } from "../rng";
import { runToEnd, totalInfected, type Model } from "../simulation";
import { uniformTown } from "../town";

const SIZE = 3000;
const FIRST = 30;
const CONTACTS = 10;
const TOWN_WEIGHT = 0.5;
const LATENT = 4;
const INFECTIOUS = 6;

/** Average lengths after rounding to whole days with a minimum of one. */
const roundedMean = (mean: number) => {
  let sum = 0;
  for (let i = 0; i < 20000; i++) sum += stay(mean, (i + 0.5) / 20000, ((i * 7919) % 20000) / 20000);
  return sum / 20000;
};
const stay = (mean: number, u: number, v: number) => Math.max(1, Math.floor(-mean * Math.log(1 - u) + v));

/** The textbook model as differential equations, solved in small steps. */
function seir(r0: number, latent: number, infectious: number) {
  const dt = 0.02;
  let [s, e, i] = [SIZE - FIRST, FIRST, 0];
  const daily: number[] = [];
  for (let day = 0; day < 180; day++) {
    let fresh = 0;
    for (let t = 0; t < 1 / dt; t++) {
      const infections = ((r0 / infectious) * s * i * dt) / SIZE;
      const onset = (e / latent) * dt;
      s -= infections;
      e += infections - onset;
      i += onset - (i / infectious) * dt;
      fresh += infections;
    }
    daily.push(fresh);
  }
  return { size: SIZE - s, daily };
}

const plain: Profile = {
  ...PROFILES.spark,
  silentInfectivity: { value: 1, range: [1, 1], source: null },
  dispersion: { value: Infinity, range: [Infinity, Infinity], source: null },
  severe: [0, 0, 0],
};

describe("a town where everybody mixes evenly", () => {
  it.each([1.6, 2.5])("follows the SEIR model at R0 = %s", (r0) => {
    const [latent, infectious] = [roundedMean(LATENT), roundedMean(INFECTIOUS)];
    const model: Model = {
      town: uniformTown(SIZE, CONTACTS),
      profile: plain,
      disease: { profile: "spark", r0, silentShare: 0, firstCases: FIRST },
      hazard: r0 / (CONTACTS * TOWN_WEIGHT * infectious),
      course: (next) => {
        const wait = Math.max(1, roundRandomly(-LATENT * Math.log(1 - next()), next));
        return { latent: wait, onset: wait, infectious: Math.max(1, roundRandomly(-INFECTIOUS * Math.log(1 - next()), next)) };
      },
      plan: [],
      budget: 0,
      tolerance: 0,
    };
    const runs = 40;
    const average = new Array<number>(180).fill(0);
    let size = 0;
    for (let i = 0; i < runs; i++) {
      const state = runToEnd(model, deriveSeed(7, i));
      size += totalInfected(state) / runs;
      state.days.slice(1).forEach((d, day) => (average[day]! += d.infected / runs));
    }
    const expected = seir(r0, latent, infectious);
    const peak = (curve: number[]) => {
      const even = smooth(curve);
      return { day: even.indexOf(Math.max(...even)), height: Math.max(...even) };
    };
    const [got, want] = [peak(average), peak(expected.daily)];
    expect(Math.abs(size / expected.size - 1)).toBeLessThan(0.04);
    expect(Math.abs(got.day - want.day)).toBeLessThanOrEqual(5);
    expect(Math.abs(got.height / want.height - 1)).toBeLessThan(0.12);
  });
});

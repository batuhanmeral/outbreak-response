import { CONTACTS } from "./catalog";
import { dice, shuffle, STREAM, type Dice } from "./rng";
import type { Place, PlaceKind, TownSettings } from "./types";

/** The town is a grid of blocks with a river running through it. */
export const GRID = { columns: 15, rows: 8 } as const;
export const BLOCKS = GRID.columns * GRID.rows;

/** Column of the river at a height from 0 to 1, as a share of the width. */
export const riverAt = (y: number) => 0.235 + 0.05 * Math.sin(y * 5);

export const blockAt = (column: number, row: number) => row * GRID.columns + column;
export const columnOf = (block: number) => block % GRID.columns;
export const rowOf = (block: number) => Math.floor(block / GRID.columns);

export function isLand(block: number): boolean {
  if (block < 0 || block >= BLOCKS || !Number.isInteger(block)) return false;
  return Math.abs((columnOf(block) + 0.5) / GRID.columns - riverAt((rowOf(block) + 0.5) / GRID.rows)) >= 0.025;
}

export const isFree = (places: readonly Place[], block: number) => isLand(block) && !places.some((p) => p.block === block);

const distance = (a: number, b: number) => Math.hypot(columnOf(a) - columnOf(b), rowOf(a) - rowOf(b));


export interface Town {
  size: number;
  /** 0 child, 1 adult, 2 senior. */
  age: Uint8Array;
  home: Int32Array;
  households: Int32Array[];
  /** Block of each household. */
  homeBlock: number[];
  /** Class or team, and the whole school or workplace. -1 for those who go to neither. */
  near: Int32Array;
  wide: Int32Array;
  /** 1 for school, 2 for work, 0 for neither. */
  daily: Uint8Array;
  groups: Int32Array[];
  /** People who use the same market, by person. -1 without a market. */
  market: Int32Array;
  everyone: Int32Array;
  hospitals: number;
  /** Contacts per day. A uniform town replaces these. */
  contacts: { school: { near: number; wide: number }; work: { near: number; wide: number }; town: number; aroundMarket: number };
  /** Order in which people are offered a vaccine: the oldest first. */
  vaccineOrder: Int32Array;
}

const MAX_HOUSEHOLD = 8;

/** Fills households: a grown-up in each, then children with adults, then the rest. */
function settle(settings: TownSettings, next: Dice): number[][] {
  const { population, householdSize } = settings;
  const children = Math.round(population * settings.children);
  const seniors = Math.round(population * settings.seniors);
  const adults = population - children - seniors;
  const count = Math.max(Math.ceil(population / MAX_HOUSEHOLD), Math.min(adults + seniors, Math.round(population / householdSize)));

  const headedBySenior = Math.min(seniors, Math.round((count * seniors * 1.2) / Math.max(1, adults + seniors)));
  const seniorHeads = Math.max(headedBySenior, count - adults);
  const homes: number[][] = Array.from({ length: count }, (_, i) => [i < seniorHeads ? 2 : 1]);
  const young = homes.slice(seniorHeads);
  const old = homes.slice(0, seniorHeads);

  const add = (age: number, options: number[][]) => {
    for (let attempt = 0; attempt < 12 && options.length > 0; attempt++) {
      // The smaller of two is taken more often, which keeps sizes close to the average.
      const a = options[Math.floor(next() * options.length)]!;
      const b = options[Math.floor(next() * options.length)]!;
      const home = next() < 0.7 && b.length < a.length ? b : a;
      if (home.length < MAX_HOUSEHOLD) return void home.push(age);
    }
    homes.reduce((a, b) => (b.length < a.length ? b : a)).push(age);
  };
  for (let i = 0; i < adults - young.length; i++) add(1, young);
  for (let i = 0; i < children; i++) add(0, young);
  for (let i = 0; i < seniors - seniorHeads; i++) add(2, next() < 0.75 ? old : homes);
  return shuffle(homes, next);
}

/** Gives every household a block. The middle of the town is denser. */
function spread(homes: number[][], places: readonly Place[], next: Dice): number[] {
  const blocks = Array.from({ length: BLOCKS }, (_, b) => b).filter((b) => isFree(places, b));
  const middle = blockAt(7, 4);
  const weight = blocks.map((b) => Math.max(0.15, 1.15 - distance(b, middle) / 8));
  const total = weight.reduce((a, b) => a + b, 0);
  const slots: number[] = [];
  let sum = 0;
  blocks.forEach((block, i) => {
    sum += weight[i]!;
    while (slots.length < Math.round((sum / total) * homes.length)) slots.push(block);
  });
  while (slots.length < homes.length) slots.push(blocks.at(-1)!);
  return shuffle(slots, next);
}

/** Splits members into groups of about `size`. */
function split(members: number[], size: number): number[][] {
  const count = Math.max(1, Math.round(members.length / size));
  const parts: number[][] = Array.from({ length: count }, () => []);
  members.forEach((m, i) => parts[i % count]!.push(m));
  return parts;
}

/** Builds the people of a town. The same settings always give the same town. */
export function buildTown(settings: TownSettings): Town {
  const next = dice(settings.seed, STREAM.town);
  const homes = settle(settings, next);
  const homeBlock = spread(homes, settings.places, next);
  const size = settings.population;
  const age = new Uint8Array(size);
  const home = new Int32Array(size);
  const households: Int32Array[] = [];
  let person = 0;
  homes.forEach((ages, h) => {
    households.push(Int32Array.from(ages, (a) => {
      age[person] = a;
      home[person] = h;
      return person++;
    }));
  });

  const everyone = Int32Array.from({ length: size }, (_, i) => i);
  const near = new Int32Array(size).fill(-1);
  const wide = new Int32Array(size).fill(-1);
  const daily = new Uint8Array(size);
  const market = new Int32Array(size).fill(-1);
  const groups: Int32Array[] = [];
  const addGroup = (members: number[]) => groups.push(Int32Array.from(members)) - 1;
  const blockOf = (p: number) => homeBlock[home[p]!]!;
  const of = (kind: PlaceKind) => settings.places.filter((p) => p.kind === kind);
  const nearest = (options: Place[], p: number) =>
    options.reduce((best, o, i) => (distance(o.block, blockOf(p)) < distance(options[best]!.block, blockOf(p)) ? i : best), 0);

  const join = (members: number[], groupSize: number, kind: number) => {
    if (members.length === 0) return;
    const all = addGroup(members);
    for (const part of split(members, groupSize)) {
      const group = addGroup(part);
      for (const p of part) {
        near[p] = group;
        wide[p] = all;
        daily[p] = kind;
      }
    }
  };

  const workers = shuffle([...everyone].filter((p) => age[p] === 1 && next() < CONTACTS.employment), next);
  const schools = of("school");
  if (schools.length > 0) {
    const pupils: number[][] = schools.map(() => []);
    for (const p of shuffle([...everyone].filter((q) => age[q] === 0), next)) pupils[nearest(schools, p)]!.push(p);
    // One grown-up per class links the school with other homes.
    for (const members of pupils) {
      if (members.length > 0) join([...workers.splice(0, Math.round(members.length / CONTACTS.classSize)), ...members], CONTACTS.classSize, 1);
    }
  }
  const workplaces = of("work");
  workplaces.forEach((_, i) => join(workers.filter((__, w) => w % workplaces.length === i), CONTACTS.teamSize, 2));

  const markets = of("market");
  if (markets.length > 0) {
    const visitors: number[][] = markets.map(() => []);
    for (const p of everyone) visitors[nearest(markets, p)]!.push(p);
    for (const members of visitors) {
      const group = addGroup(members);
      for (const p of members) market[p] = group;
    }
  }

  const vaccineOrder = Int32Array.from([2, 1, 0].flatMap((a) => shuffle([...everyone].filter((p) => age[p] === a), next)));
  return {
    size,
    age,
    home,
    households,
    homeBlock,
    near,
    wide,
    daily,
    groups,
    market,
    everyone,
    hospitals: of("hospital").length,
    contacts: CONTACTS,
    vaccineOrder,
  };
}

/** Everybody lives alone and meets anybody: the setting in which the textbook SEIR model holds. */
export function uniformTown(size: number, contactsPerDay: number): Town {
  const everyone = Int32Array.from({ length: size }, (_, i) => i);
  const none = () => new Int32Array(size).fill(-1);
  return {
    size,
    age: new Uint8Array(size).fill(1),
    home: everyone,
    households: Array.from(everyone, (p) => Int32Array.of(p)),
    homeBlock: Array.from(everyone, () => 0),
    near: none(),
    wide: none(),
    daily: new Uint8Array(size),
    groups: [],
    market: none(),
    everyone,
    hospitals: 0,
    contacts: { ...CONTACTS, town: contactsPerDay },
    vaccineOrder: everyone,
  };
}

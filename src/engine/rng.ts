/** Finalizer from MurmurHash3: spreads close integers over the 32-bit range. */
export function mix(value: number): number {
  let h = value >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Seed of the i-th run of a Monte Carlo batch. */
export function deriveSeed(seed: number, index: number): number {
  return mix((mix(seed) + Math.imul(index + 1, 0x9e3779b1)) >>> 0);
}

/** Every use of chance has its own stream. Adding one at the end keeps the others as they are. */
export const STREAM = {
  town: 1,
  first: 2,
  traits: 3,
  partner: 4,
  contact: 5,
  infection: 6,
  seeksTest: 7,
  testResult: 8,
  otherIllness: 9,
  recall: 10,
} as const;

/**
 * A roll in [0, 1) that belongs to an event, not to a position in a sequence.
 * The same people meeting on the same day get the same roll whatever else
 * happens, so a measure changes only the infections it acts on.
 */
export function roll(seed: number, stream: number, a = 0, b = 0, c = 0): number {
  let h = mix(seed + Math.imul(stream, 0x9e3779b1));
  h = mix(h ^ Math.imul(a + 1, 0x85ebca77));
  h = mix(h + Math.imul(b + 1, 0xc2b2ae3d));
  h = mix(h ^ Math.imul(c + 1, 0x27d4eb2f));
  return h / 4294967296;
}

export type Dice = () => number;

/** Mulberry32, for places that need a run of numbers. */
export function dice(seed: number, stream: number, a = 0): Dice {
  let state = mix(deriveSeed(seed, stream) + Math.imul(a + 1, 0x85ebca77));
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normal(next: Dice): number {
  return Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
}

export const lognormal = (next: Dice, median: number, sigma: number) => median * Math.exp(sigma * normal(next));

/** Gamma distribution by Marsaglia and Tsang, with a mean of `mean`. */
export function gamma(next: Dice, mean: number, shape: number): number {
  const boosted = shape < 1 ? shape + 1 : shape;
  const d = boosted - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = normal(next);
    const v = (1 + c * x) ** 3;
    if (v <= 0) continue;
    const u = 1 - next();
    if (Math.log(u) >= 0.5 * x * x + d - d * v + d * Math.log(v)) continue;
    const raw = shape < 1 ? d * v * (1 - next()) ** (1 / shape) : d * v;
    return (raw * mean) / shape;
  }
}

/** Rounds up or down so that the average stays the same. */
export const roundRandomly = (value: number, next: Dice) => Math.floor(value + next());

export function shuffle<T>(items: T[], next: Dice): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

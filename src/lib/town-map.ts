import { BLOCKS, columnOf, GRID, isFree, isLand, riverAt, rowOf, type Town } from "@/engine/town";
import type { Place } from "@/engine/types";

/** Size of the drawing before it is scaled to the screen. */
export const WORLD = { width: 1200, height: 660 } as const;

export type Point = [number, number];

/** Bends the grid a little: towns are not chessboards. */
export const warp = (u: number, v: number): Point => [u * 1140 + 26 * Math.sin(v * 5 + u * 3) + 27, v * 625 + 20 * Math.sin(u * 7 + 1) + 18];

const GAP = { x: 0.0055, y: 0.0099 };

/** A point inside a block, from (0, 0) at one corner to (1, 1) at the other. */
export function inBlock(block: number, a: number, b: number): Point {
  const u = columnOf(block) / GRID.columns + GAP.x + (1 / GRID.columns - 2 * GAP.x) * a;
  const v = rowOf(block) / GRID.rows + GAP.y + (1 / GRID.rows - 2 * GAP.y) * b;
  return warp(u, v);
}

export const outline = (block: number, inset = 0): Point[] => [
  inBlock(block, inset, inset),
  inBlock(block, 1 - inset, inset),
  inBlock(block, 1 - inset, 1 - inset),
  inBlock(block, inset, 1 - inset),
];

export const LAND = Array.from({ length: BLOCKS }, (_, b) => b).filter(isLand);

export const RIVER: Point[] = Array.from({ length: 61 }, (_, i) => {
  const v = -1 + i * 0.05;
  return warp(riverAt(v), v);
});

/** The land block closest to a point of the drawing. */
export function nearestBlock(x: number, y: number, allowed: (block: number) => boolean = () => true): number | null {
  let best: number | null = null;
  let least = Infinity;
  for (const block of LAND) {
    if (!allowed(block)) continue;
    const [bx, by] = inBlock(block, 0.5, 0.5);
    const d = Math.hypot(bx - x, by - y);
    if (d < least) [best, least] = [block, d];
  }
  return best;
}

/** The next free block in a direction, skipping the river and other places. */
export function neighbor(places: readonly Place[], block: number, dx: number, dy: number): number | null {
  let [column, row] = [columnOf(block) + dx, rowOf(block) + dy];
  while (column >= 0 && column < GRID.columns && row >= 0 && row < GRID.rows) {
    const next = row * GRID.columns + column;
    if (isFree(places, next)) return next;
    column += dx;
    row += dy;
  }
  return null;
}

export interface Layout {
  /** x and y of each person, one after the other. */
  at: Float32Array;
  /** Distance between two people of the same home. */
  spacing: number;
}

const layouts = new WeakMap<Town, Layout>();

/** Puts every person next to the others of the household. */
export function layoutOf(town: Town): Layout {
  const known = layouts.get(town);
  if (known) return known;

  const byBlock = new Map<number, number[]>();
  town.homeBlock.forEach((block, home) => {
    const homes = byBlock.get(block);
    if (homes) homes.push(home);
    else byBlock.set(block, [home]);
  });
  const cells = [...byBlock].map(([block, homes]) => {
    const columns = Math.ceil(Math.sqrt(homes.length * 1.05));
    return { block, homes, columns, rows: Math.ceil(homes.length / columns) };
  });
  const grid = (people: number) => {
    const across = Math.ceil(Math.sqrt(people));
    return { across, down: Math.ceil(people / across) };
  };
  let spacing = 8.5;
  for (const { homes, columns, rows } of cells) {
    for (const home of homes) {
      const { across, down } = grid(town.households[home]!.length);
      spacing = Math.min(spacing, 62 / columns / (across + 0.5), 56 / rows / (down + 0.5));
    }
  }
  const at = new Float32Array(town.size * 2);
  for (const { block, homes, columns, rows } of cells) {
    homes.forEach((home, i) => {
      const [x, y] = inBlock(block, ((i % columns) + 0.5) / columns, (Math.floor(i / columns) + 0.5) / rows);
      const people = town.households[home]!;
      const { across, down } = grid(people.length);
      people.forEach((person, n) => {
        at[person * 2] = x + ((n % across) - (across - 1) / 2) * spacing;
        at[person * 2 + 1] = y + (Math.floor(n / across) - (down - 1) / 2) * spacing;
      });
    });
  }
  const layout = { at, spacing };
  layouts.set(town, layout);
  return layout;
}

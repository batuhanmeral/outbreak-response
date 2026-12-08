import type { Town } from "@/engine/town";
import { NEVER, type Place, type SimState } from "@/engine/types";
import { markOf, type Mark } from "@/lib/sight";
import { currentTheme, type Theme } from "@/lib/theme";
import { inBlock, LAND, layoutOf, outline, RIVER, WORLD, type Point } from "@/lib/town-map";

const COLORS = ["map", "block", "water", "building", "ink", "ink-2", "susceptible", "incubating", "infectious", "recovered"] as const;
export type Palette = Record<(typeof COLORS)[number], string>;

const palettes = new Map<Theme, Palette>();

/** The canvas cannot use CSS variables, so the browser is asked once per theme what they mean. */
export function readPalette(): Palette {
  const theme = currentTheme();
  const known = palettes.get(theme);
  if (known) return known;
  const probe = document.createElement("i");
  document.body.append(probe);
  const palette = Object.fromEntries(
    COLORS.map((name) => {
      probe.style.color = `var(--color-${name})`;
      return [name, getComputedStyle(probe).color];
    }),
  ) as Palette;
  probe.remove();
  palettes.set(theme, palette);
  return palette;
}

export interface Fit {
  scale: number;
  x: number;
  y: number;
}

export function fitTo(width: number, height: number): Fit {
  const scale = Math.min(width / WORLD.width, height / WORLD.height);
  return { scale, x: (width - WORLD.width * scale) / 2, y: (height - WORLD.height * scale) / 2 };
}

export interface Scene {
  town: Town;
  places: readonly Place[];
  state: SimState | null;
  official: boolean;
  closed: { school: boolean; work: boolean };
  /** People to connect with a strong line, in order. */
  chain: readonly number[];
}

type Context = CanvasRenderingContext2D;

function polygon(c: Context, points: readonly Point[]) {
  c.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
}

function drawGround(c: Context, { places, closed }: Scene, colors: Palette) {
  c.strokeStyle = colors.water;
  c.lineWidth = 36;
  c.lineCap = "round";
  polygon(c, RIVER);
  c.stroke();
  c.fillStyle = colors.block;
  for (const block of LAND) {
    polygon(c, outline(block));
    c.fill();
  }
  for (const { kind, block } of places) {
    polygon(c, outline(block, 0.13));
    c.closePath();
    if ((kind === "school" && closed.school) || (kind === "work" && closed.work)) {
      c.strokeStyle = colors["ink-2"];
      c.lineWidth = 2;
      c.setLineDash([6, 5]);
      c.stroke();
      c.setLineDash([]);
    } else {
      c.fillStyle = colors.building;
      c.fill();
    }
  }
}

function drawMark(c: Context, mark: Mark, x: number, y: number, unit: number, colors: Palette) {
  const dot = (radius: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, radius, 0, 7);
    c.fill();
  };
  switch (mark) {
    case "unknown":
      return dot(unit, colors.susceptible);
    case "incubating":
      return dot(unit * 1.45, colors.incubating);
    case "symptomatic":
    case "case":
      return dot(unit * 1.9, colors.infectious);
    case "silent":
      c.strokeStyle = colors.infectious;
      c.lineWidth = unit * 0.65;
      c.beginPath();
      c.arc(x, y, unit * 1.5, 0, 7);
      return c.stroke();
    case "recovered":
    case "oldCase":
      return dot(unit * 1.2, colors.recovered);
    case "dead":
      c.strokeStyle = colors.ink;
      c.lineWidth = unit * 0.75;
      c.beginPath();
      c.moveTo(x - unit * 1.3, y - unit * 1.3);
      c.lineTo(x + unit * 1.3, y + unit * 1.3);
      c.moveTo(x + unit * 1.3, y - unit * 1.3);
      c.lineTo(x - unit * 1.3, y + unit * 1.3);
      return c.stroke();
    case "hospital":
      // Drawn in the hospital. The empty place at home stays visible.
      return dot(unit * 0.5, colors.susceptible);
  }
}

/** Curves from the source of an infection to the person infected. */
function arc(c: Context, from: Point, to: Point) {
  c.beginPath();
  c.moveTo(...from);
  c.quadraticCurveTo((from[0] + to[0]) / 2, Math.min(from[1], to[1]) - Math.hypot(from[0] - to[0], from[1] - to[1]) * 0.16, ...to);
  c.stroke();
}

export function drawTown(c: Context, scene: Scene, colors: Palette) {
  const { town, state, official, places, chain } = scene;
  drawGround(c, scene, colors);
  const { at, spacing } = layoutOf(town);
  const unit = Math.min(3, spacing * 0.34);
  const where = (person: number): Point => [at[person * 2]!, at[person * 2 + 1]!];

  if (state && !official && chain.length === 0) {
    c.strokeStyle = colors.infectious;
    c.lineWidth = 1.4;
    for (let p = 0; p < town.size; p++) {
      const age = state.day - state.exposedAt[p]!;
      const by = state.infector[p]!;
      if (by < 0 || age < 0 || age > 1 || state.exposedAt[p] === NEVER) continue;
      c.globalAlpha = age === 0 ? 0.75 : 0.3;
      arc(c, where(by), where(p));
    }
    c.globalAlpha = 1;
  }

  const patients: number[] = [];
  const later: [number, Mark][] = [];
  for (let p = 0; p < town.size; p++) {
    const mark = state ? markOf(state, p, official) : "unknown";
    if (mark === "hospital") patients.push(p);
    // Cases go on top of their neighbors.
    if (mark === "unknown" || mark === "recovered" || mark === "oldCase" || mark === "hospital") drawMark(c, mark, ...where(p), unit, colors);
    else later.push([p, mark]);
  }
  for (const [p, mark] of later) drawMark(c, mark, ...where(p), unit, colors);

  const hospitals = places.filter((p) => p.kind === "hospital");
  if (hospitals.length > 0) {
    c.fillStyle = colors.infectious;
    const perHospital = Math.ceil(patients.length / hospitals.length);
    const across = Math.max(5, Math.ceil(Math.sqrt(perHospital * 1.3)));
    const cell = 0.62 / across;
    patients.forEach((_, i) => {
      const slot = Math.floor(i / hospitals.length);
      const [x, y] = inBlock(hospitals[i % hospitals.length]!.block, 0.21 + (slot % across) * cell, 0.22 + Math.floor(slot / across) * cell);
      const side = Math.min(8, cell * 58);
      c.fillRect(x - side / 2, y - side / 2, side, side);
    });
  }

  if (chain.length > 0) {
    c.strokeStyle = colors.infectious;
    c.lineWidth = 2.5;
    for (let i = 1; i < chain.length; i++) arc(c, where(chain[i - 1]!), where(chain[i]!));
    for (const p of chain) drawMark(c, "symptomatic", ...where(p), Math.max(unit, 2.6), colors);
  }
}

/** The person drawn closest to a point, if it is close enough to be meant. */
export function personAt(town: Town, x: number, y: number, reach: number): number | null {
  const { at } = layoutOf(town);
  let best: number | null = null;
  let least = reach;
  for (let p = 0; p < town.size; p++) {
    const d = Math.hypot(at[p * 2]! - x, at[p * 2 + 1]! - y);
    if (d < least) [best, least] = [p, d];
  }
  return best;
}

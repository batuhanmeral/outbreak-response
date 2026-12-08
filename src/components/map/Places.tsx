"use client";

import { useRef } from "react";
import { useTranslations } from "use-intl";
import { columnOf, isFree, rowOf } from "@/engine/town";
import type { Place } from "@/engine/types";
import { inBlock, nearestBlock, neighbor } from "@/lib/town-map";
import { useApp } from "@/store/app";
import type { Fit } from "./draw";

/** Names under the buildings. */
export function PlaceNames({ places, fit }: { places: readonly Place[]; fit: Fit }) {
  const t = useTranslations("place");
  if (fit.scale < 0.55) return null;
  return places.map(({ id, kind, block }) => {
    const [x, y] = inBlock(block, 0.5, 0.94);
    return (
      <span
        key={id}
        aria-hidden
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-xs font-semibold whitespace-nowrap"
        style={{ left: x * fit.scale + fit.x, top: y * fit.scale + fit.y }}
      >
        {t(kind)}
      </span>
    );
  });
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Buildings that can be dragged, or moved and removed with the keyboard. */
export function PlaceHandles({ places, fit }: { places: readonly Place[]; fit: Fit }) {
  const t = useTranslations();
  const selected = useApp((s) => s.place);
  const { selectPlace, movePlace, removePlace } = useApp.getState();
  const dragging = useRef<string | null>(null);

  return places.map((place) => {
    const { id, kind, block } = place;
    const [x, y] = inBlock(block, 0.5, 0.5);
    const active = selected === id;
    return (
      <button
        key={id}
        type="button"
        aria-pressed={active}
        aria-label={t("town.placeLabel", { place: t(`place.${kind}`), column: columnOf(block) + 1, row: rowOf(block) + 1 })}
        className={`absolute touch-none cursor-grab rounded-[4px] border-2 active:cursor-grabbing ${active ? "border-ink" : "border-transparent hover:border-ink-2"}`}
        style={{
          width: 66 * fit.scale,
          height: 62 * fit.scale,
          left: (x - 33) * fit.scale + fit.x,
          top: (y - 31) * fit.scale + fit.y,
        }}
        onFocus={() => selectPlace(id)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = id;
          selectPlace(id);
        }}
        onPointerMove={(e) => {
          if (dragging.current !== id) return;
          const frame = e.currentTarget.parentElement!.getBoundingClientRect();
          const target = nearestBlock(
            (e.clientX - frame.left - fit.x) / fit.scale,
            (e.clientY - frame.top - fit.y) / fit.scale,
            (b) => b === block || isFree(places, b),
          );
          if (target !== null && target !== block) movePlace(id, target);
        }}
        onPointerUp={() => (dragging.current = null)}
        onPointerCancel={() => (dragging.current = null)}
        onKeyDown={(e) => {
          if (e.key === "Delete" || e.key === "Backspace") {
            e.preventDefault();
            removePlace(id);
          }
          const arrow = ARROWS[e.key];
          if (!arrow) return;
          e.preventDefault();
          const target = neighbor(places, block, ...arrow);
          if (target !== null) movePlace(id, target);
        }}
      />
    );
  });
}

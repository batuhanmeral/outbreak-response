"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { useTheme } from "../ThemeButton";
import { useSize } from "../useSize";
import { drawTown, fitTo, readPalette, type Fit, type Scene } from "./draw";

interface Props extends Partial<Pick<Scene, "state" | "official" | "closed" | "chain">>, Pick<Scene, "town" | "places"> {
  label: string;
  onPoint?: (x: number, y: number, fit: Fit) => void;
  onLeave?: () => void;
  onPress?: (x: number, y: number, fit: Fit) => void;
  /** Elements on top of the drawing, placed with the same scale. */
  children?: (fit: Fit) => ReactNode;
}

const OPEN = { school: false, work: false };
const NOBODY: number[] = [];

export function TownMap({ town, places, state = null, official = false, closed = OPEN, chain = NOBODY, label, onPoint, onLeave, onPress, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height } = useSize(box);
  const theme = useTheme();
  const fit = fitTo(width, height);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || width === 0) return;
    const ratio = window.devicePixelRatio || 1;
    element.width = Math.round(width * ratio);
    element.height = Math.round(height * ratio);
    const { scale, x, y } = fitTo(width, height);
    context.setTransform(scale * ratio, 0, 0, scale * ratio, x * ratio, y * ratio);
    drawTown(context, { town, places, state, official, closed, chain }, readPalette());
  }, [town, places, state, official, closed, chain, width, height, theme]);

  const at = (event: PointerEvent, send?: (x: number, y: number, fit: Fit) => void) => {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    send?.((event.clientX - left - fit.x) / fit.scale, (event.clientY - top - fit.y) / fit.scale, fit);
  };
  return (
    <div ref={box} className="relative h-full w-full overflow-hidden bg-map">
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className="absolute inset-0 h-full w-full"
        onPointerMove={(e) => at(e, onPoint)}
        onPointerLeave={onLeave}
        onPointerDown={(e) => at(e, onPress)}
      />
      {width > 0 && children?.(fit)}
    </div>
  );
}

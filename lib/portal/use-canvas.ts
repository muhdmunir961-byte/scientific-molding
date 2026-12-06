'use client';

/**
 * Draw a canvas on mount and whenever its dependencies change.
 *
 * ── Why this is a hook and not part of the chart module ─────────────────
 * `clamp-chart.ts` is pure drawing: a context and some numbers in, pixels out.
 * Adding React to it would make the one file that can be checked in isolation
 * depend on a renderer. So the drawing stays pure and the plumbing lives here.
 *
 * The width is read from the parent box and the canvas is never told its own
 * width in CSS — that mistake caused a resize loop in an earlier revision where
 * the canvas grew the parent that it was measuring.
 *
 * @param {(ctx: CanvasRenderingContext2D, width: number, height: number) => void} draw
 * @param {number} height CSS height in pixels
 * @returns {React.RefObject<HTMLCanvasElement|null>}
 */

import { useCallback, useEffect, useRef } from 'react';

import { setupCanvas } from './clamp-chart';

export function useCanvas(
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  height: number,
) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  const paint = useCallback(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const width = canvas.parentElement?.clientWidth ?? 0;
    if (width <= 0) return;
    const ctx = setupCanvas(canvas, width, height);
    if (ctx) draw(ctx, width, height);
  }, [draw, height]);

  useEffect(() => {
    paint();
    const observer = new ResizeObserver(paint);
    const parent = ref.current?.parentElement;
    if (parent) observer.observe(parent);
    return () => observer.disconnect();
  }, [paint]);

  return ref;
}

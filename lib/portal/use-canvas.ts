'use client';

/**
 * Draw a canvas on mount and whenever its dependencies change.
 *
 * ── Why this is a hook and not part of the chart module ─────────────────
 * `clamp-chart.ts` is pure drawing: a context and some numbers in, pixels out.
 * Adding React to it would make the one file that can be checked in isolation
 * depend on a renderer. So the drawing stays pure and the plumbing lives here.
 *
 * The width is read from the canvas's own box and the canvas is never told its
 * own width in CSS — that mistake caused a resize loop in an earlier revision
 * where the canvas grew the parent that it was measuring.
 *
 * ── Why `canvas.clientWidth` and not the parent's ───────────────────────
 * The parent is `.sheet-chart`, which has 10px of horizontal padding. Reading
 * `parentElement.clientWidth` therefore reports the content box PLUS the
 * padding — 331px for a 311px canvas — and every chart drew 20px wider than the
 * paper it was printed on. The symptom was subtle and real: tick labels and
 * legend keys ran past the right edge of their panel, and on A4 the last tick
 * sat outside the card. The canvas knows its own width; ask it.
 *
 * ── Why the height may be a function of the width ───────────────────────
 * A wrapped legend needs more room on a narrow sheet than on a wide one. The
 * stack chart packs its labels into lines that fit the measured width, so the
 * number of lines — and therefore the height — is only known after measuring.
 * Passing a function lets the caller ask the drawing code how tall it wants to
 * be, at the width it is actually going to be, instead of guessing a constant
 * and clipping the overflow.
 *
 * @param {(ctx: CanvasRenderingContext2D, width: number, height: number) => void} draw
 * @param {number|((width: number) => number)} height CSS height in pixels
 * @returns {React.RefObject<HTMLCanvasElement|null>}
 */

import { useCallback, useEffect, useRef } from 'react';

import { setupCanvas } from './clamp-chart';

export function useCanvas(
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  height: number | ((width: number) => number),
) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  const paint = useCallback(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const width = canvas.clientWidth || canvas.parentElement?.clientWidth || 0;
    if (width <= 0) return;

    /*
     * Measure with a scratch 1×1 context first when the height depends on the
     * width, so the canvas buffer is allocated at the size the drawing needs
     * rather than being resized after the fact.
     */
    let resolved = typeof height === 'function' ? height(width) : height;
    if (!Number.isFinite(resolved) || resolved <= 0) resolved = 60;

    const ctx = setupCanvas(canvas, width, resolved);
    if (ctx) draw(ctx, width, resolved);
  }, [draw, height]);

  useEffect(() => {
    paint();
    const observer = new ResizeObserver(paint);
    const node = ref.current;
    if (node) observer.observe(node);
    const parent = node?.parentElement;
    if (parent) observer.observe(parent);
    return () => observer.disconnect();
  }, [paint]);

  return ref;
}

/**
 * Canvas charts for the clamp force calculator — drawn by hand, no library.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY CANVAS AND WHY NO CHARTING PACKAGE
 *
 *  A charting library is 80–200 kB to draw four shapes: a line, a bar, a stack
 *  and a scale. The project's rule is no new dependency without a written
 *  reason, and "we did not want to write 40 lines of arc maths" is not one.
 *
 *  Canvas rather than SVG because every chart here redraws on a drag: the
 *  sensitivity curve moves with the safety margin, the pressure gauge moves
 *  with the override. Redrawing a canvas is one call; re-serialising a
 *  thousand SVG nodes per frame is not.
 *
 *  ── The two rules every function here follows ───────────────────────────
 *  1. **Pure drawing.** Each function takes a 2D context and plain data. No
 *     state, no globals, no fetching. Given the same numbers it produces the
 *     same pixels, which is what makes it checkable.
 *  2. **Device pixels are the caller's business.** `setupCanvas` scales the
 *     context once; every function below then works in CSS pixels and does not
 *     care what the display density is.
 * ════════════════════════════════════════════════════════════════════════
 */

/** Palette, kept here so the charts and the panel agree. */
const INK = '#2b2723';
const MUTED = '#8a8377';
const LINE = '#e6e0d6';
const ORANGE = '#c24d10';
const ORANGE_SOFT = '#e8631c';
const YELLOW = '#ffc93c';
const GREEN = '#2f7d4f';
const PAPER = '#ffffff';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * Size a canvas for the display and return a context in CSS pixels.
 *
 * ── The width must NOT be written to `style` ────────────────────────────
 * A canvas has two sizes: its CSS box and its pixel buffer. The buffer is set
 * here (buffer = CSS size × devicePixelRatio), and the CSS box is left to the
 * stylesheet's `width: 100%`.
 *
 * An earlier version also wrote `canvas.style.width = '<measured>px'`, and that
 * caused a resize loop: the canvas became as wide as the measured parent, which
 * made the parent wider, which made the next measurement wider. On a phone the
 * charts ended up 1800px wide inside a 390px screen and the page scrolled
 * sideways; on desktop they were double the column. Measuring the parent and
 * then growing the parent is the whole bug — so the display width is now the
 * stylesheet's business and only the buffer is ours.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {number} cssWidth
 * @param {number} cssHeight
 * @returns {CanvasRenderingContext2D|null}
 */
export function setupCanvas(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
): CanvasRenderingContext2D | null {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const width = Math.max(1, Math.floor(cssWidth));
  const height = Math.max(1, Math.floor(cssHeight));

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return ctx;
}

/** A rounded rectangle path, since `roundRect` is not everywhere. */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/** Text with an explicit size, weight and colour. */
function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: { size?: number; weight?: number; colour?: string; align?: CanvasTextAlign; baseline?: CanvasTextBaseline } = {},
): void {
  ctx.font = `${options.weight ?? 400} ${options.size ?? 11}px ${FONT}`;
  ctx.fillStyle = options.colour ?? INK;
  ctx.textAlign = options.align ?? 'left';
  ctx.textBaseline = options.baseline ?? 'alphabetic';
  ctx.fillText(text, x, y);
}

/* ================================================================ 1. ladder */

export interface LadderOptions {
  /** Every press capacity available, short ton, ascending. */
  readonly capacities: readonly number[];
  /** The requirement, short ton. */
  readonly requirement: number;
  /** The capacity the requirement chose, or null when nothing fits. */
  readonly chosen: number | null;
  /** Width in CSS pixels. */
  readonly width: number;
  /** Height in CSS pixels. */
  readonly height: number;
}

/**
 * The machine ladder: one row of press sizes with the requirement marked.
 *
 * ── Why a ladder and not a bar chart ────────────────────────────────────
 * The question is not "how big is the number". It is "which press do I book".
 * A bar chart of one value answers nothing; a row of the actual presses with
 * the requirement standing on it answers the question the operator has.
 */
export function drawMachineLadder(ctx: CanvasRenderingContext2D, options: LadderOptions): void {
  const { width, height, capacities, requirement, chosen } = options;
  const padX = 10;
  const trackY = Math.round(height * 0.42);
  const trackH = 10;
  const usable = width - padX * 2;

  const max = Math.max(...capacities, requirement, 1);
  const xOf = (value: number): number => padX + (value / max) * usable;

  ctx.fillStyle = LINE;
  roundRect(ctx, padX, trackY, usable, trackH, trackH / 2);
  ctx.fill();

  const fillWidth = Math.max(2, xOf(requirement) - padX);
  const gradient = ctx.createLinearGradient(padX, 0, padX + fillWidth, 0);
  gradient.addColorStop(0, ORANGE);
  gradient.addColorStop(1, YELLOW);
  ctx.fillStyle = gradient;
  roundRect(ctx, padX, trackY, fillWidth, trackH, trackH / 2);
  ctx.fill();

  /* Ticks: a short mark per press, the chosen one longer and labelled. */
  for (const capacity of capacities) {
    const x = xOf(capacity);
    const isChosen = chosen !== null && capacity === chosen;
    const past = capacity <= requirement;

    ctx.strokeStyle = isChosen ? ORANGE : past ? MUTED : LINE;
    ctx.lineWidth = isChosen ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, trackY + trackH + 3);
    ctx.lineTo(x, trackY + trackH + (isChosen ? 12 : 7));
    ctx.stroke();

    if (isChosen) {
      label(ctx, `${capacity}`, x, trackY + trackH + 24, {
        size: 11,
        weight: 700,
        colour: ORANGE,
        align: 'center',
      });
    } else if (capacity === capacities[0] || capacity === capacities[capacities.length - 1]) {
      label(ctx, `${capacity}`, x, trackY + trackH + 21, {
        size: 9.5,
        colour: MUTED,
        align: 'center',
      });
    }
  }

  /* The requirement marker. */
  const markerX = xOf(requirement);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(markerX, trackY + trackH / 2, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 2;
  ctx.stroke();

  const markerLabel = `${Math.round(requirement)} ton`;
  ctx.font = `700 10.5px ${FONT}`;
  const textWidth = ctx.measureText(markerLabel).width;
  const labelX = Math.min(Math.max(markerX, padX + textWidth / 2 + 2), width - textWidth / 2 - 2);

  ctx.fillStyle = INK;
  roundRect(ctx, labelX - textWidth / 2 - 6, trackY - 22, textWidth + 12, 16, 8);
  ctx.fill();
  label(ctx, markerLabel, labelX, trackY - 15, {
    size: 10.5,
    weight: 700,
    colour: PAPER,
    align: 'center',
  });
}

/* =========================================================== 2. comparison */

export interface CompareOptions {
  /** Force by the factor method, short ton. */
  readonly factor: number;
  /** Force by the pressure method, short ton. */
  readonly pressure: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Two methods, two bars, one shared scale.
 *
 * Drawn on the same axis on purpose: the whole value of a second method is
 * seeing whether it lands in the same place, and two axes would manufacture
 * agreement that is not there.
 */
export function drawMethodComparison(ctx: CanvasRenderingContext2D, options: CompareOptions): void {
  const { width, height, factor, pressure } = options;
  const padLeft = 74;
  const padRight = 12;
  const rowH = 34;
  const barH = 16;
  const top = 4;

  const max = Math.max(factor, pressure, 1);
  const usable = width - padLeft - padRight;

  const rows = [
    { text: 'Factor', value: factor, colour: ORANGE },
    { text: 'Pressure', value: pressure, colour: ORANGE_SOFT },
  ];

  rows.forEach((row, index) => {
    const y = top + index * rowH;
    label(ctx, row.text, 0, y + barH / 2 + 4, { size: 10.5, colour: MUTED });

    ctx.fillStyle = '#f4f1ea';
    roundRect(ctx, padLeft, y, usable, barH, barH / 2);
    ctx.fill();

    const barWidth = Math.max(3, (row.value / max) * usable);
    ctx.fillStyle = row.colour;
    roundRect(ctx, padLeft, y, barWidth, barH, barH / 2);
    ctx.fill();

    const valueText = `${row.value.toFixed(1)} ton`;
    const left = padLeft + barWidth + 8;
    const fitsOutside = left + 56 < width;
    label(ctx, valueText, fitsOutside ? left : padLeft + barWidth - 8, y + barH / 2 + 4, {
      size: 10.5,
      weight: 700,
      colour: fitsOutside ? INK : PAPER,
      align: fitsOutside ? 'left' : 'right',
    });
  });

  /* The 5% band, drawn as a bracket so "aligned" is something you can see. */
  const spread = Math.abs(factor - pressure) / Math.max(factor, pressure, 1);
  const verdictText = spread <= 0.05 ? 'within 5%' : `${(spread * 100).toFixed(1)}% apart`;
  label(ctx, verdictText, width - padRight, height - 2, {
    size: 10,
    weight: 600,
    colour: spread <= 0.05 ? GREEN : ORANGE,
    align: 'right',
  });
}

/* ================================================================ 3. stack */

export interface Slice {
  readonly label: string;
  readonly value: number;
  readonly colour: string;
}

/**
 * Projected area as one stacked bar.
 *
 * ── Why a stack and not a pie ───────────────────────────────────────────
 * A pie needs a legend and a colour lookup per slice to read anything, and at
 * four slices the eye cannot compare angles. A stack is read left to right in
 * the same order every time, and each segment can carry its own number when it
 * is wide enough.
 */
export function drawAreaStack(ctx: CanvasRenderingContext2D, options: {
  slices: readonly Slice[];
  width: number;
  height: number;
}): void {
  const { slices, width, height } = options;
  const barH = 22;
  const top = 2;
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);

  ctx.fillStyle = '#f4f1ea';
  roundRect(ctx, 0, top, width, barH, 8);
  ctx.fill();

  if (total <= 0) {
    label(ctx, 'No projected area yet', width / 2, top + barH / 2 + 4, {
      size: 10.5,
      colour: MUTED,
      align: 'center',
    });
    return;
  }

  let x = 0;
  slices.forEach((slice, index) => {
    const w = (slice.value / total) * width;
    if (w <= 0) return;

    ctx.save();
    roundRect(ctx, 0, top, width, barH, 8);
    ctx.clip();
    ctx.fillStyle = slice.colour;
    ctx.fillRect(x, top, w, barH);
    ctx.restore();

    if (w > 44) {
      const share = `${Math.round((slice.value / total) * 100)}%`;
      label(ctx, share, x + w / 2, top + barH / 2 + 4, {
        size: 10,
        weight: 700,
        colour: index === 2 ? INK : PAPER,
        align: 'center',
      });
    }

    x += w;
  });

  /* Legend, one line, in slice order. */
  let legendX = 0;
  const legendY = top + barH + 15;
  slices.forEach((slice) => {
    ctx.fillStyle = slice.colour;
    roundRect(ctx, legendX, legendY - 8, 9, 9, 3);
    ctx.fill();

    const text = `${slice.label} ${slice.value.toFixed(1)}`;
    ctx.font = `400 10px ${FONT}`;
    const textW = ctx.measureText(text).width;
    label(ctx, text, legendX + 13, legendY, { size: 10, colour: MUTED });
    legendX += 13 + textW + 14;
  });

  void height;
}

/* =============================================================== 4. curve */

export interface CurveOptions {
  readonly points: readonly { areaCm2: number; factorShortTon: number; pressureShortTon: number }[];
  /** Where the live calculation sits, for the dot. */
  readonly marker: { areaCm2: number; shortTon: number } | null;
  /** The press capacities, drawn as faint horizontal rules. */
  readonly capacities: readonly number[];
  readonly width: number;
  readonly height: number;
}

/**
 * Force against projected area, both methods.
 *
 * ── What this chart is for ──────────────────────────────────────────────
 * A single number tells you what this part needs. This tells you what the NEXT
 * part will need — the relationship is linear in area, and seeing the slope is
 * what lets an engineer judge a quotation without re-entering numbers. The
 * press capacities are drawn as faint rules so "we cross into a 250" is
 * visible rather than something to work out.
 */
export function drawForceCurve(ctx: CanvasRenderingContext2D, options: CurveOptions): void {
  const { points, marker, capacities, width, height } = options;
  if (points.length < 2) return;

  const padLeft = 44;
  const padRight = 10;
  const padTop = 8;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxArea = points[points.length - 1]!.areaCm2;
  const maxForce = Math.max(
    ...points.map((point) => Math.max(point.factorShortTon, point.pressureShortTon)),
    marker?.shortTon ?? 0,
    1,
  );

  const xOf = (area: number): number => padLeft + (area / Math.max(maxArea, 1)) * plotW;
  const yOf = (force: number): number => padTop + plotH - (force / maxForce) * plotH;

  /* Capacity rules, drawn under everything. */
  ctx.save();
  ctx.beginPath();
  ctx.rect(padLeft, padTop, plotW, plotH);
  ctx.clip();

  for (const capacity of capacities) {
    if (capacity > maxForce) continue;
    const y = yOf(capacity);
    ctx.strokeStyle = '#f0ece4';
    ctx.setLineDash([2, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + plotW, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  /* Axes. */
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padLeft, padTop);
  ctx.lineTo(padLeft, padTop + plotH);
  ctx.lineTo(padLeft + plotW, padTop + plotH);
  ctx.stroke();

  const line = (key: 'factorShortTon' | 'pressureShortTon', colour: string): void => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((point, index) => {
      const x = xOf(point.areaCm2);
      const y = yOf(point[key]);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };

  line('pressureShortTon', ORANGE_SOFT);
  line('factorShortTon', ORANGE);

  if (marker) {
    const x = xOf(marker.areaCm2);
    const y = yOf(marker.shortTon);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.restore();

  /* Axis labels. */
  label(ctx, `${Math.round(maxForce)}`, padLeft - 6, padTop + 4, {
    size: 9.5,
    colour: MUTED,
    align: 'right',
  });
  label(ctx, '0', padLeft - 6, padTop + plotH, { size: 9.5, colour: MUTED, align: 'right' });
  label(ctx, 'short ton', padLeft - 6, padTop - 1, { size: 8.5, colour: MUTED, align: 'right' });

  label(ctx, '0', padLeft, height - 8, { size: 9.5, colour: MUTED, align: 'center' });
  label(ctx, `${Math.round(maxArea)} cm²`, padLeft + plotW, height - 8, {
    size: 9.5,
    colour: MUTED,
    align: 'right',
  });

  /* Legend. */
  let lx = padLeft + 4;
  const ly = padTop + 10;
  [
    { text: 'Factor', colour: ORANGE },
    { text: 'Pressure', colour: ORANGE_SOFT },
  ].forEach((entry) => {
    ctx.strokeStyle = entry.colour;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 3);
    ctx.lineTo(lx + 12, ly - 3);
    ctx.stroke();
    label(ctx, entry.text, lx + 16, ly, { size: 9.5, colour: MUTED });
    lx += 16 + ctx.measureText(entry.text).width + 16;
  });
}

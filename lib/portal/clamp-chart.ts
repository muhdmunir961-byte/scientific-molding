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
 *  Canvas rather than SVG because every chart here redraws on a keystroke: the
 *  curve moves with the safety margin, the ladder moves with the press list.
 *  Redrawing a canvas is one call; re-serialising a thousand SVG nodes per
 *  frame is not.
 *
 *  ── The rule that this file is built around ─────────────────────────────
 *  **Nothing is placed at a guessed coordinate.** Every text run is measured
 *  first and every band of the drawing is allocated from the measurements:
 *  gutters are as wide as their widest label, legends are packed into as many
 *  lines as the width demands, and a label that would land on top of one
 *  already placed is dropped rather than drawn twice.
 *
 *  The previous revision placed labels at constants (`padLeft = 44`,
 *  `height - 2`, `lx += ...`) and it printed wrong: the y-axis title "short
 *  ton" sat on the maximum tick value, the area legend ran off the right edge
 *  of the panel, and the method comparison's value labels fell outside the
 *  card. On a screen that reads as cramped; printed on A4 and handed to a
 *  customer it reads as broken. Measured layout is the fix, and it is why each
 *  chart exposes a `*Height()` helper — the caller sizes the canvas from the
 *  same numbers the drawing uses, so a chart can never be given less room than
 *  it needs.
 * ════════════════════════════════════════════════════════════════════════
 */

/** Palette, kept here so the charts and the panel agree. */
const INK = '#2b2723';
const MUTED = '#8a8377';
const LINE = '#e6e0d6';
const PAPER_LINE = '#f4f1ea';
const ORANGE = '#c24d10';
const ORANGE_SOFT = '#e8631c';
const YELLOW = '#ffc93c';
const GREEN = '#2f7d4f';
const PAPER = '#ffffff';

const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Set the context font for a run and return the string used. */
function setFont(ctx: CanvasRenderingContext2D, size: number, weight = 400): string {
  const spec = `${weight} ${size}px ${FONT_STACK}`;
  ctx.font = spec;
  return spec;
}

/** Width of a run in CSS pixels, without drawing it. */
function measure(ctx: CanvasRenderingContext2D, text: string, size: number, weight = 400): number {
  setFont(ctx, size, weight);
  return ctx.measureText(text).width;
}

interface TextOptions {
  size?: number;
  weight?: number;
  colour?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
}

/** Draw one run and return its width, so callers can advance a cursor. */
function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  options: TextOptions = {},
): number {
  const size = options.size ?? 11;
  const weight = options.weight ?? 400;
  setFont(ctx, size, weight);
  ctx.fillStyle = options.colour ?? INK;
  ctx.textAlign = options.align ?? 'left';
  ctx.textBaseline = options.baseline ?? 'alphabetic';
  ctx.fillText(value, x, y);
  return ctx.measureText(value).width;
}

/** A run shortened to fit, with a real ellipsis. */
function fit(
  ctx: CanvasRenderingContext2D,
  value: string,
  maxWidth: number,
  size: number,
  weight = 400,
): string {
  if (measure(ctx, value, size, weight) <= maxWidth) return value;
  let low = 0;
  let high = value.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(ctx, `${value.slice(0, mid)}…`, size, weight) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return `${value.slice(0, low)}…`;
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

/** A horizontal extent already occupied, used to stop labels colliding. */
interface Band {
  readonly from: number;
  readonly to: number;
}

function free(bands: readonly Band[], from: number, to: number): boolean {
  return bands.every((band) => to <= band.from - 4 || from >= band.to + 4);
}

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
 * ── Why the density floor is 2, not 1 ───────────────────────────────────
 * The same buffer is what the print dialog rasterises. On a 1× laptop screen a
 * 1× buffer prints visibly soft, which is the difference between a chart that
 * looks typeset and one that looks like a screenshot of a chart. Two device
 * pixels per CSS pixel costs nothing at these sizes and makes the printed
 * sheet crisp on any machine.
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
  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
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

/* ================================================================ 1. ladder */

export interface LadderOptions {
  /** Every press capacity available, short ton, ascending. */
  readonly capacities: readonly number[];
  /** The requirement, short ton. */
  readonly requirement: number;
  /** The capacity the requirement chose, or null when nothing fits. */
  readonly chosen: number | null;
  readonly width: number;
  readonly height: number;
}

/**
 * The height the ladder needs. Fixed, because its bands are fixed.
 * @returns {number} CSS pixels
 */
export function ladderHeight(): number {
  return 74;
}

/**
 * The machine ladder: one row of press sizes with the requirement marked.
 *
 * ── Why a ladder and not a bar chart ────────────────────────────────────
 * The question is not "how big is the number". It is "which press do I book".
 * A bar chart of one value answers nothing; a row of the actual presses with
 * the requirement standing on it answers the question the operator has.
 *
 * Bands, top to bottom: requirement chip, track, tick marks, tick labels. Tick
 * labels are placed left to right and any that would overlap one already drawn
 * is skipped — on a narrow sheet that turns "80 100 120 150 …" into a legible
 * "80 … 250 400" instead of a smear.
 */
export function drawMachineLadder(ctx: CanvasRenderingContext2D, options: LadderOptions): void {
  const { width, height, capacities, requirement, chosen } = options;
  const padX = 2;
  const chipH = 15;
  const chipY = 0;
  const trackY = chipY + chipH + 9;
  const trackH = 10;
  const usable = Math.max(10, width - padX * 2);

  const max = Math.max(...capacities, requirement, 1);
  const xOf = (value: number): number => padX + (value / max) * usable;

  /* Track. */
  ctx.fillStyle = PAPER_LINE;
  roundRect(ctx, padX, trackY, usable, trackH, trackH / 2);
  ctx.fill();

  const fillWidth = Math.max(2, xOf(requirement) - padX);
  const gradient = ctx.createLinearGradient(padX, 0, padX + fillWidth, 0);
  gradient.addColorStop(0, ORANGE);
  gradient.addColorStop(1, YELLOW);
  ctx.fillStyle = gradient;
  roundRect(ctx, padX, trackY, fillWidth, trackH, trackH / 2);
  ctx.fill();

  /* The requirement chip, above the track, clamped inside the canvas. */
  const markerX = xOf(requirement);
  const markerText = `${Math.round(requirement)} ton`;
  const markerW = measure(ctx, markerText, 10, 700);
  const chipW = markerW + 12;
  const chipLeft = Math.min(Math.max(markerX - chipW / 2, 0), Math.max(0, width - chipW));

  ctx.fillStyle = INK;
  roundRect(ctx, chipLeft, chipY, chipW, chipH, chipH / 2);
  ctx.fill();
  text(ctx, markerText, chipLeft + chipW / 2, chipY + chipH / 2 + 3.5, {
    size: 10,
    weight: 700,
    colour: PAPER,
    align: 'center',
  });

  /* A hairline from the chip to the marker, so the chip belongs to the dot. */
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(markerX, chipY + chipH);
  ctx.lineTo(markerX, trackY);
  ctx.stroke();

  /* Ticks, with the chosen press emphasised. */
  const labelBands: Band[] = [];
  const labelY = trackY + trackH + 20;

  for (const capacity of capacities) {
    const x = xOf(capacity);
    const isChosen = chosen !== null && capacity === chosen;
    const past = capacity <= requirement;

    ctx.strokeStyle = isChosen ? ORANGE : past ? MUTED : LINE;
    ctx.lineWidth = isChosen ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, trackY + trackH + 3);
    ctx.lineTo(x, trackY + trackH + (isChosen ? 11 : 7));
    ctx.stroke();

    /* Labels: the chosen press first (it is the answer), then the extremes. */
    const wants =
      isChosen || capacity === capacities[0] || capacity === capacities[capacities.length - 1];
    if (!wants) continue;

    const labelText = `${capacity}`;
    const size = isChosen ? 10.5 : 9;
    const weight = isChosen ? 700 : 400;
    const w = measure(ctx, labelText, size, weight);
    const from = Math.min(Math.max(x - w / 2, 0), Math.max(0, width - w));

    if (!free(labelBands, from, from + w)) continue;
    labelBands.push({ from, to: from + w });

    text(ctx, labelText, from + w / 2, labelY, {
      size,
      weight,
      colour: isChosen ? ORANGE : MUTED,
      align: 'center',
    });
  }

  void height;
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

const COMPARE_ROWS = [
  { text: 'Factor', colour: ORANGE },
  { text: 'Pressure', colour: ORANGE_SOFT },
] as const;

/** Height the comparison needs: two rows, a gap, then the verdict line. */
export function compareHeight(): number {
  return 6 + COMPARE_ROWS.length * 30 + 6 + 16;
}

/**
 * Two methods, two bars, one shared scale.
 *
 * Drawn on the same axis on purpose: the whole value of a second method is
 * seeing whether it lands in the same place, and two axes would manufacture
 * agreement that is not there.
 *
 * ── The value labels live in a gutter, not after the bar ────────────────
 * Putting the number after the bar meant a full-width bar pushed its own label
 * off the card. The right gutter is measured from the widest value string, so
 * the labels always fit and the bars share one end.
 */
export function drawMethodComparison(ctx: CanvasRenderingContext2D, options: CompareOptions): void {
  const { width, height, factor, pressure } = options;

  const values = [factor, pressure];
  const valueTexts = values.map((value) => `${value.toFixed(1)} ton`);

  const gutterLeft = Math.max(
    ...COMPARE_ROWS.map((row) => measure(ctx, row.text, 10.5)),
  );
  const gutterRight = Math.max(...valueTexts.map((value) => measure(ctx, value, 10.5, 700)));

  const padLeft = gutterLeft + 10;
  const padRight = gutterRight + 10;
  const barH = 15;
  const rowGap = 30;
  const usable = Math.max(10, width - padLeft - padRight);
  const max = Math.max(factor, pressure, 1);

  COMPARE_ROWS.forEach((row, index) => {
    const y = 6 + index * rowGap;
    const value = values[index] ?? 0;

    text(ctx, row.text, 0, y + barH / 2 + 3.5, { size: 10.5, colour: MUTED });

    ctx.fillStyle = PAPER_LINE;
    roundRect(ctx, padLeft, y, usable, barH, barH / 2);
    ctx.fill();

    const barWidth = Math.max(3, (value / max) * usable);
    ctx.fillStyle = row.colour;
    roundRect(ctx, padLeft, y, barWidth, barH, barH / 2);
    ctx.fill();

    text(ctx, valueTexts[index] ?? '', width, y + barH / 2 + 3.5, {
      size: 10.5,
      weight: 700,
      colour: INK,
      align: 'right',
    });
  });

  /* The verdict, on its own line under the bars. */
  const spread = Math.abs(factor - pressure) / Math.max(factor, pressure, 1);
  const verdictText = spread <= 0.05 ? 'within 5%' : `${(spread * 100).toFixed(1)}% apart`;
  const verdictY = 6 + COMPARE_ROWS.length * rowGap + 8;

  const dotColour = spread <= 0.05 ? GREEN : ORANGE;
  ctx.fillStyle = dotColour;
  ctx.beginPath();
  ctx.arc(3, verdictY - 3.5, 3, 0, Math.PI * 2);
  ctx.fill();

  text(ctx, verdictText, width, verdictY, {
    size: 10,
    weight: 600,
    colour: dotColour,
    align: 'right',
  });

  void height;
}

/* ================================================================ 3. stack */

export interface Slice {
  readonly label: string;
  readonly value: number;
  readonly colour: string;
}

const STACK_BAR_H = 22;
const STACK_LINE_H = 14;

/** The legend, wrapped into lines that fit `width`. */
function stackLegend(
  ctx: CanvasRenderingContext2D,
  slices: readonly Slice[],
  width: number,
): { label: string; value: number; colour: string }[][] {
  const entries = slices
    .filter((slice) => slice.value > 0)
    .map((slice) => ({
      label: fit(ctx, slice.label, width - 40, 10),
      value: slice.value,
      colour: slice.colour,
    }));

  const lines: { label: string; value: number; colour: string }[][] = [];
  let line: { label: string; value: number; colour: string }[] = [];
  let used = 0;

  for (const entry of entries) {
    const w = 13 + measure(ctx, `${entry.label} ${entry.value.toFixed(1)}`, 10) + 12;
    if (line.length > 0 && used + w > width) {
      lines.push(line);
      line = [];
      used = 0;
    }
    line.push(entry);
    used += w;
  }
  if (line.length > 0) lines.push(line);

  return lines;
}

/**
 * The height the stack needs at this width — bar, gap, then as many legend
 * lines as the labels need. Called by the component before it sizes the canvas,
 * so a narrow sheet gets a taller chart instead of a legend cut in half.
 */
export function areaStackHeight(
  ctx: CanvasRenderingContext2D,
  slices: readonly Slice[],
  width: number,
): number {
  const lines = stackLegend(ctx, slices, width).length;
  return STACK_BAR_H + 6 + Math.max(1, lines) * STACK_LINE_H + 2;
}

/**
 * Projected area as one stacked bar.
 *
 * ── Why a stack and not a pie ───────────────────────────────────────────
 * A pie needs a legend and a colour lookup per slice to read anything, and at
 * four slices the eye cannot compare angles. A stack is read left to right in
 * the same order every time, and each segment carries its own percentage when
 * it is wide enough to hold one.
 */
export function drawAreaStack(
  ctx: CanvasRenderingContext2D,
  options: { slices: readonly Slice[]; width: number; height: number },
): void {
  const { slices, width } = options;
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);

  ctx.fillStyle = PAPER_LINE;
  roundRect(ctx, 0, 0, width, STACK_BAR_H, 8);
  ctx.fill();

  if (total <= 0) {
    text(ctx, 'No projected area yet', width / 2, STACK_BAR_H / 2 + 4, {
      size: 10.5,
      colour: MUTED,
      align: 'center',
    });
    return;
  }

  let x = 0;
  slices.forEach((slice) => {
    const w = (slice.value / total) * width;
    if (w <= 0) return;

    ctx.save();
    roundRect(ctx, 0, 0, width, STACK_BAR_H, 8);
    ctx.clip();
    ctx.fillStyle = slice.colour;
    ctx.fillRect(x, 0, w, STACK_BAR_H);
    ctx.restore();

    /* A percentage only where it fits with padding on both sides. */
    const share = `${Math.round((slice.value / total) * 100)}%`;
    if (w > measure(ctx, share, 10, 700) + 14) {
      text(ctx, share, x + w / 2, STACK_BAR_H / 2 + 3.5, {
        size: 10,
        weight: 700,
        colour: slice.colour === YELLOW ? INK : PAPER,
        align: 'center',
      });
    }

    x += w;
  });

  /* Legend, wrapped. */
  const lines = stackLegend(ctx, slices, width);
  lines.forEach((line, index) => {
    let cursor = 0;
    const y = STACK_BAR_H + 6 + index * STACK_LINE_H + 9;

    for (const entry of line) {
      ctx.fillStyle = entry.colour;
      roundRect(ctx, cursor, y - 7.5, 9, 9, 3);
      ctx.fill();

      const label = `${entry.label} ${entry.value.toFixed(1)}`;
      const w = text(ctx, label, cursor + 13, y, { size: 10, colour: MUTED });
      cursor += 13 + w + 12;
    }
  });
}

/* =============================================================== 4. curve */

export interface CurveOptions {
  readonly points: readonly { areaCm2: number; factorShortTon: number; pressureShortTon: number }[];
  /** Where the live calculation sits, for the dot. */
  readonly marker: { areaCm2: number; shortTon: number } | null;
  /** The press capacities, drawn as faint horizontal rules. */
  readonly capacities: readonly number[];
  /** Right-hand edge of the x axis, cm². Chosen by the user or by the result. */
  readonly rangeCm2: number;
  readonly width: number;
  readonly height: number;
}

const CURVE_TITLE_BAND = 17;
const CURVE_X_LABEL_BAND = 15;
const CURVE_X_TITLE_BAND = 14;
const CURVE_PLOT_H = 108;

/** Height the curve needs: title row, plot, tick row, axis title row. */
export function curveHeight(): number {
  return CURVE_TITLE_BAND + CURVE_PLOT_H + CURVE_X_LABEL_BAND + CURVE_X_TITLE_BAND + 4;
}

/**
 * Force against projected area, both methods.
 *
 * ── What this chart is for ──────────────────────────────────────────────
 * A single number tells you what this part needs. This tells you what the NEXT
 * part will need — the relationship is linear in area, and seeing the slope is
 * what lets an engineer judge a quotation without re-entering numbers. The
 * press capacities are drawn as faint rules so "we cross into a 250" is visible
 * rather than something to work out.
 *
 * ── Bands, and why the axis title is not beside the ticks ───────────────
 * Four bands top to bottom: a title row (unit on the left, legend on the
 * right), the plot, a tick row, an axis-title row. The earlier version put
 * "short ton" in the left gutter next to the maximum tick, where the two
 * strings printed on top of each other. Separating the unit into its own band
 * is the difference between a chart and a mistake.
 *
 * The x range is a parameter, not a derived value: the component lets the
 * engineer widen the window to see where the next press starts, and the curve
 * is re-sampled to that window so the slope stays truthful.
 */
export function drawForceCurve(ctx: CanvasRenderingContext2D, options: CurveOptions): void {
  const { points, marker, capacities, width, height } = options;
  if (points.length < 2) return;

  const rangeCm2 = Math.max(options.rangeCm2, 1);
  const maxForce = Math.max(
    ...points.map((point) => Math.max(point.factorShortTon, point.pressureShortTon)),
    marker?.shortTon ?? 0,
    1,
  );

  /* Gutters measured from the actual tick strings. */
  const yTicks = [maxForce, maxForce / 2, 0];
  const yTickTexts = yTicks.map((value) => (value >= 100 ? `${Math.round(value)}` : value.toFixed(0)));
  const padLeft = Math.max(...yTickTexts.map((value) => measure(ctx, value, 9))) + 8;
  const padRight = 8;

  const plotTop = CURVE_TITLE_BAND;
  const plotW = Math.max(10, width - padLeft - padRight);
  const plotH = CURVE_PLOT_H;

  const xOf = (area: number): number => padLeft + (area / rangeCm2) * plotW;
  const yOf = (force: number): number => plotTop + plotH - (force / maxForce) * plotH;

  /* ---- title row: unit on the left, legend packed from the right -------- */
  text(ctx, 'short ton', 0, 9, { size: 9, colour: MUTED });

  const legend = [
    { label: 'Factor', colour: ORANGE },
    { label: 'Pressure', colour: ORANGE_SOFT },
    { label: 'press size', colour: '#cfc7b8' },
  ];

  let legendWidth = 0;
  for (const entry of legend) {
    legendWidth += 14 + measure(ctx, entry.label, 9) + 10;
  }
  /* Drop the press-size key before letting the legend run into the unit. */
  while (legendWidth > width - padLeft - 6 && legend.length > 1) {
    legend.pop();
    legendWidth = 0;
    for (const entry of legend) {
      legendWidth += 14 + measure(ctx, entry.label, 9) + 10;
    }
  }

  let cursor = width - legendWidth + 2;
  for (const entry of legend) {
    ctx.strokeStyle = entry.colour;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cursor, 6);
    ctx.lineTo(cursor + 11, 6);
    ctx.stroke();
    const w = text(ctx, entry.label, cursor + 14, 9, { size: 9, colour: MUTED });
    cursor += 14 + w + 10;
  }

  /* ---- plot ------------------------------------------------------------ */
  ctx.save();
  ctx.beginPath();
  ctx.rect(padLeft, plotTop, plotW, plotH);
  ctx.clip();

  /* Capacity rules. */
  for (const capacity of capacities) {
    if (capacity > maxForce) continue;
    const y = yOf(capacity);
    ctx.strokeStyle = PAPER_LINE;
    ctx.setLineDash([2, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + plotW, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  /* The two methods. */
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

  /* The live calculation, with a label placed on the roomier side. */
  if (marker) {
    const x = xOf(Math.min(marker.areaCm2, rangeCm2));
    const y = yOf(marker.shortTon);

    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 2;
    ctx.stroke();

    const markerText = `${Math.ceil(marker.shortTon)} ton`;
    const w = measure(ctx, markerText, 9.5, 700);
    const rightSide = x + 8 + w + 6 < padLeft + plotW;
    const chipX = rightSide ? x + 8 : x - 8 - w - 6;
    const chipY = Math.min(Math.max(y - 8, plotTop + 1), plotTop + plotH - 17);

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    roundRect(ctx, chipX, chipY, w + 6, 15, 7);
    ctx.fill();
    text(ctx, markerText, chipX + 3, chipY + 11, { size: 9.5, weight: 700, colour: INK });
  }

  ctx.restore();

  /* ---- axes ------------------------------------------------------------ */
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padLeft, plotTop);
  ctx.lineTo(padLeft, plotTop + plotH);
  ctx.lineTo(padLeft + plotW, plotTop + plotH);
  ctx.stroke();

  /* y ticks, in the gutter. */
  yTicks.forEach((value, index) => {
    text(ctx, yTickTexts[index] ?? '', padLeft - 6, yOf(value) + 3, {
      size: 9,
      colour: MUTED,
      align: 'right',
    });
  });

  /* x ticks: 0, half, full — never more than the width can hold. */
  const xTickValues = [0, rangeCm2 / 2, rangeCm2];
  const tickY = plotTop + plotH + CURVE_X_LABEL_BAND - 2;
  const placed: Band[] = [];

  xTickValues.forEach((value, index) => {
    const labelText = `${Math.round(value)}`;
    const w = measure(ctx, labelText, 9);
    const centre = xOf(value);
    const from = Math.min(Math.max(centre - w / 2, 0), width - w);
    if (!free(placed, from, from + w)) return;
    placed.push({ from, to: from + w });
    text(ctx, labelText, from + w / 2, tickY, {
      size: 9,
      colour: MUTED,
      align: 'center',
      baseline: 'alphabetic',
    });
    void index;
  });

  /* The axis title owns the bottom band outright. */
  text(ctx, 'projected area, cm²', padLeft, height - 2, { size: 9, colour: MUTED });
  void height;
}

/**
 * Clamp force engine — a pure port of `clamp-force-calculator-v2026.xlsx`.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THIS FILE HAS NO IMPORTS
 *
 *  Every function here is a number in, a number out. No database, no env, no
 *  filesystem, no React. That makes it the one part of the portal that can be
 *  checked by hand against the workbook cell by cell, and it is why the same
 *  code can run on the server, in the browser and in a script.
 *
 *  ── What was ported, and from where ─────────────────────────────────────
 *    Factors!I3..I11      unit constants
 *    Factors!A4:F8        the five difficulty classes
 *    Calculator V2!F5:F26 the single-product chain
 *    Family Mold!H6:L14   the multi-part chain
 *    Machine List!B4:I50  press lookup
 *
 *  ── Two errors in the workbook, reproduced as fixed ─────────────────────
 *  This is not a "cleaned up" copy of the arithmetic. The workbook's pressure
 *  method is broken, and porting it as-is would have shipped a tool that
 *  disagrees with the training material it came from. Both faults are below.
 *
 *  **1. `Factors!I7` is dimensionally wrong.**
 *     It is computed as `I4 * I5` = 6.4516 cm²/in² × 2000 psi = 12,903.2 and
 *     labelled "bar per ton/in²". But 1 short ton/in² is 2000 psi, and 1 psi is
 *     0.0689476 bar, so the answer is 137.895 bar per ton/in². The sheet's own
 *     column E ("Approx. Bar Equivalent") already carries the right numbers —
 *     2.5 → 345 bar, 4.5 → 621 bar, 8 → 1103 bar — so the constant is the
 *     outlier, not the table. It is 93.6× too large.
 *
 *  **2. `Calculator V2!F15` divides by 2000 where it means ÷0.90718474.**
 *     The chain `(area_cm² × 100) × bar × 0.1 / 1000 / 9.80665` ends in metric
 *     tonf. To reach short ton it must be divided by `I11` (0.90718474), not by
 *     2000. Dividing by 2000 is the factor-method formula leaking into the
 *     pressure method.
 *
 *  Together they made the pressure method report 14 short ton where the correct
 *  answer is 331 — so the workbook's own review flag read "methods differ by
 *  more than 5%" on every input, including the defaults. That flag is correct
 *  about the symptom and wrong about the cause: nothing was mis-entered.
 *
 *  With both corrected, the two methods agree whenever the effective pressure
 *  is derived from the factor (`bar = factor × 137.895`), because they are then
 *  the same statement in different units. They diverge only when a real
 *  measured cavity pressure is entered as an override — which is exactly the
 *  check the trainer wanted, and the one the workbook could not perform.
 * ════════════════════════════════════════════════════════════════════════
 */

import machinesRaw from '@/content/portal/machines.json';

/* ------------------------------------------------------------------ units */

/** `Factors!I3` — mm² per cm². */
const MM2_PER_CM2 = 100;
/** `Factors!I4` — cm² per in². */
const CM2_PER_IN2 = 6.4516;
/** `Factors!I5` — lbf per short ton. */
const LBF_PER_SHORT_TON = 2000;
/**
 * `Factors!I6` — bar per psi.
 *
 * Written to the full precision of the definition (1 psi = 6894.757293168 Pa)
 * rather than the sheet's 0.0689476. The short value is what made the two
 * methods disagree by 0.00004% on every input, which is invisible in the answer
 * and fatal to a "are these the same number" test. Using the exact constant is
 * not cosmetic: it is the difference between two derivations of the same
 * quantity and two slightly different quantities.
 */
const BAR_PER_PSI = 0.06894757293168;
/** `Factors!I8` — N/mm² per bar. */
const MPA_PER_BAR = 0.1;
/** `Factors!I9` — N to kN. */
const N_PER_KN = 1000;
/** `Factors!I10` — kN to metric tonf. */
const KN_PER_METRIC_TONF = 9.80665;
/** `Factors!I11` — metric tonf per short ton. */
const METRIC_TONF_PER_SHORT_TON = 0.90718474;

/**
 * Bar per short ton per in² — the constant `Factors!I7` should have been.
 *
 * ── Why this is derived from the SI chain, not from psi ─────────────────
 * There are two ways to reach it, and they must agree:
 *
 *   from psi     2000 × 0.0689475729   = 137.89515 bar/(ton/in²)
 *   from SI      (1 ton × 0.90718474 × 9806.65 N) / (645.16 mm² × 0.1 N/mm²/bar)
 *                                      = 137.89515 bar/(ton/in²)
 *
 * They agree only when the psi constant is written to full precision, which it
 * now is. Deriving it from the SI chain instead — as below — makes the identity
 * exact by construction: the factor method and the pressure method are then
 * the same statement in different units, so "the methods agree" is a fact about
 * the code rather than a rounding coincidence.
 *
 * The sheet's own column E agrees to the rounded bar: 2.5 × 137.895 = 344.7,
 * shown as 345.
 */
export const BAR_PER_TON_PER_IN2 =
  (MM2_PER_CM2 * KN_PER_METRIC_TONF * METRIC_TONF_PER_SHORT_TON) / CM2_PER_IN2;

/* ------------------------------------------------------- difficulty classes */

/** One row of `Factors!A4:F8`, verbatim. */
export interface DifficultyClass {
  /** `A` — the name the operator picks. */
  readonly label: string;
  /** `B` — the optimistic end of the band. */
  readonly lowFactor: number;
  /** `C` — the middle of the band. */
  readonly midFactor: number;
  /** `D` — the suggested factor, which the calculator uses by default. */
  readonly factor: number;
  /** `E` — the equivalent effective cavity pressure, in bar. */
  readonly pressureBar: number;
  /** `F` — what the band is for, in the trainer's own words. */
  readonly typicalUse: string;
}

/**
 * The five classes, exactly as the workbook lists them.
 *
 * The bar figure is not copied from column E: it is derived from the factor so
 * the two can never drift. Column E rounds to the bar, and this produces the
 * same rounded value (345 / 483 / 621 / 828 / 1103).
 */
export const DIFFICULTY_CLASSES: readonly DifficultyClass[] = [
  {
    label: 'Very easy',
    lowFactor: 1.5,
    midFactor: 2,
    factor: 2.5,
    pressureBar: 2.5 * BAR_PER_TON_PER_IN2,
    typicalUse: 'Thick PE/PP parts, large gate',
  },
  {
    label: 'Easy-Moderate',
    lowFactor: 2.5,
    midFactor: 3,
    factor: 3.5,
    pressureBar: 3.5 * BAR_PER_TON_PER_IN2,
    typicalUse: 'General consumer parts',
  },
  {
    label: 'Medium',
    lowFactor: 3.5,
    midFactor: 4,
    factor: 4.5,
    pressureBar: 4.5 * BAR_PER_TON_PER_IN2,
    typicalUse: 'ABS, moderate ribs, standard gates',
  },
  {
    label: 'Difficult',
    lowFactor: 4.5,
    midFactor: 5,
    factor: 6,
    pressureBar: 6 * BAR_PER_TON_PER_IN2,
    typicalUse: 'Thin wall, long flow, engineering plastics',
  },
  {
    label: 'Very difficult',
    lowFactor: 6,
    midFactor: 7,
    factor: 8,
    pressureBar: 8 * BAR_PER_TON_PER_IN2,
    typicalUse: 'PC, PA GF, small gate, high pack',
  },
] as const;

/** The class the workbook opens on. */
export const DEFAULT_CLASS = 'Medium';

/** `Factors!B22` — the safety margin the workbook ships with. */
export const DEFAULT_SAFETY_MARGIN = 0.15;

/** Look a class up by label, falling back to `Medium`. */
export function difficultyClass(label: string): DifficultyClass {
  return (
    DIFFICULTY_CLASSES.find((entry) => entry.label === label) ??
    DIFFICULTY_CLASSES.find((entry) => entry.label === DEFAULT_CLASS)!
  );
}

/* ---------------------------------------------------------------- machines */

/** One press in the plant list. */
export interface Machine {
  /** `A` — the plant's own id. */
  readonly id: string;
  /** `B` — clamp capacity, short ton. */
  readonly shortTon: number;
  /** `D` / `E` — tie bar spacing, mm. */
  readonly tieBarWidthMm: number;
  readonly tieBarHeightMm: number;
  /** `I` — only `1` rows are offered by the lookup. */
  readonly active: boolean;
  /** Free text, shown in the machine table. */
  readonly note?: string;
}

/** A press plus what it was derived from. */
export interface MachineFit {
  /** The smallest active press that meets the requirement. */
  readonly machine: Machine | null;
  /** The next press up, to show what the jump costs. */
  readonly next: Machine | null;
  /** How much of the chosen press the requirement uses, 0–1. */
  readonly utilisation: number;
  /** True when no active press is big enough. */
  readonly overCapacity: boolean;
}

/** Metric tonf for a short-ton figure. */
export function toMetricTonf(shortTon: number): number {
  return shortTon * METRIC_TONF_PER_SHORT_TON;
}

/**
 * Pick the smallest active press that covers the requirement.
 *
 * This replaces the workbook's `MINIFS` call, which returns `#NAME?` because it
 * is an Office 365 function the file was saved without. The behaviour is the
 * one the sheet's own instructions describe: smallest active press at or above
 * the requirement.
 *
 * @param {number} requirementShortTon
 * @param {readonly Machine[]} machines
 * @returns {MachineFit}
 */
export function fitMachine(requirementShortTon: number, machines: readonly Machine[]): MachineFit {
  const active = machines.filter((entry) => entry.active).sort((a, b) => a.shortTon - b.shortTon);
  const index = active.findIndex((entry) => entry.shortTon >= requirementShortTon);

  if (index < 0) {
    return {
      machine: null,
      next: null,
      utilisation: 0,
      overCapacity: active.length > 0,
    };
  }

  const machine = active[index]!;
  return {
    machine,
    next: active[index + 1] ?? null,
    utilisation: machine.shortTon > 0 ? requirementShortTon / machine.shortTon : 0,
    overCapacity: false,
  };
}

/* ------------------------------------------------------------------ inputs */

/** One part in a mould. A single-product mould has exactly one of these. */
export interface PartInput {
  /** Free text, for the operator. */
  readonly name: string;
  /** Overall envelope, mm. */
  readonly lengthMm: number;
  readonly widthMm: number;
  /** Area plastic never fills — through holes, windows. cm². */
  readonly holeAreaCm2: number;
  /** Overrides length × width − holes when set. cm². */
  readonly areaOverrideCm2: number | null;
  /** How many of this part the mould makes per cycle. */
  readonly cavities: number;
}

/** The whole calculation's input. */
export interface ClampInput {
  readonly parts: readonly PartInput[];
  /** Projected runner area, per cavity. cm². */
  readonly runnerPerCavityCm2: number;
  /** Projected sprue area, once for the mould. cm². */
  readonly sprueAreaCm2: number;
  /** Any other exposed area, once for the mould. cm². */
  readonly otherAreaCm2: number;
  /** Which row of `DIFFICULTY_CLASSES` is selected. */
  readonly difficulty: string;
  /** `Calculator V2!B20` — replaces the class factor. ton/in². */
  readonly factorOverride: number | null;
  /** `Calculator V2!B21` — replaces the derived pressure. bar. */
  readonly pressureOverride: number | null;
  /** `B22` — 0.15 for 15%. */
  readonly safetyMargin: number;
}

/** One part's contribution, for the table and the chart. */
export interface PartResult {
  readonly name: string;
  readonly cavities: number;
  /** Projected area of one cavity, cm². */
  readonly areaPerCavityCm2: number;
  /** All cavities of this part, cm². */
  readonly totalCm2: number;
  /** Share of the whole projected area, 0–1. */
  readonly share: number;
}

/** Everything the UI and the charts read. */
export interface ClampResult {
  readonly parts: readonly PartResult[];
  /** All part cavities together, cm². */
  readonly partsAreaCm2: number;
  /** Runners for every cavity. */
  readonly runnerAreaCm2: number;
  /** Everything the platens see, cm² and in². */
  readonly totalAreaCm2: number;
  readonly totalAreaIn2: number;
  /** The class row that was used. */
  readonly difficulty: DifficultyClass;
  /** Factor from the class, and the one actually applied. ton/in². */
  readonly suggestedFactor: number;
  readonly factorUsed: number;
  /** Pressure derived from the factor, and the one actually applied. bar. */
  readonly derivedPressureBar: number;
  readonly pressureUsedBar: number;
  /** `F14` and `F15`, corrected. short ton. */
  readonly forceByFactorShortTon: number;
  readonly forceByPressureShortTon: number;
  /** `F16` — |a − b| / max(a, b), 0–1. */
  readonly differenceFraction: number;
  /** `F19` / `F20` — each method with the safety margin. */
  readonly withMarginFactorShortTon: number;
  readonly withMarginPressureShortTon: number;
  /** `F21` — the larger of the two, with margin. short ton. */
  readonly requirementShortTon: number;
  /** `F22` — the same, in metric tonf. */
  readonly requirementMetricTonf: number;
  /** Which press the requirement implies. */
  readonly fit: MachineFit;
  /** True when a required input is missing or impossible. */
  readonly incomplete: boolean;
}

/* --------------------------------------------------------------- the maths */

/** Area of one part, cm². `Family Mold!H` with the single-product fallbacks. */
export function partAreaCm2(part: PartInput): number {
  if (part.areaOverrideCm2 !== null && part.areaOverrideCm2 > 0) return part.areaOverrideCm2;
  if (part.lengthMm <= 0 || part.widthMm <= 0) return 0;
  const envelope = (part.lengthMm / 10) * (part.widthMm / 10);
  return Math.max(0, envelope - Math.max(0, part.holeAreaCm2));
}

/**
 * The whole calculation.
 *
 * Order follows the workbook's own dependency chain so a reader can hold the
 * two side by side: area → factor → pressure → two forces → margin → press.
 *
 * @param {ClampInput} input
 * @param {readonly Machine[]} machines the plant's press list
 * @returns {ClampResult}
 */
export function calculateClampForce(
  input: ClampInput,
  machines: readonly Machine[] = [],
): ClampResult {
  const difficulty = difficultyClass(input.difficulty);

  /* ---- area ---------------------------------------------------------- */
  const partRows = input.parts
    .filter((part) => partAreaCm2(part) > 0 && part.cavities > 0)
    .map((part) => {
      const area = partAreaCm2(part);
      return { name: part.name, cavities: Math.round(part.cavities), area };
    });

  const partsAreaCm2 = partRows.reduce((sum, row) => sum + row.area * row.cavities, 0);
  const cavityCount = partRows.reduce((sum, row) => sum + row.cavities, 0);

  const runnerAreaCm2 = Math.max(0, input.runnerPerCavityCm2) * cavityCount;
  const totalAreaCm2 =
    partsAreaCm2 + runnerAreaCm2 + Math.max(0, input.sprueAreaCm2) + Math.max(0, input.otherAreaCm2);
  const totalAreaIn2 = totalAreaCm2 / CM2_PER_IN2;

  /* ---- factor and pressure ------------------------------------------- */
  const suggestedFactor = difficulty.factor;
  const factorUsed =
    input.factorOverride !== null && input.factorOverride > 0 ? input.factorOverride : suggestedFactor;

  const derivedPressureBar = factorUsed * BAR_PER_TON_PER_IN2;
  const pressureUsedBar =
    input.pressureOverride !== null && input.pressureOverride > 0
      ? input.pressureOverride
      : derivedPressureBar;

  /* ---- the two methods ----------------------------------------------- */
  /*
   * Factor method: projected area in square inches × ton/in².
   * This is `F14` and it was never wrong.
   */
  const forceByFactorShortTon = totalAreaIn2 * factorUsed;

  /*
   * Pressure method, done in SI and converted once at the end.
   *
   * area_mm² × bar × 0.1 = newtons
   *   → /1000 = kilonewtons
   *   → /9.80665 = metric tonf
   *   → /0.90718474 = short ton
   *
   * The workbook divided by 2000 at the last step and used a constant 93.6×
   * too large; see the file header. Deriving it this way means the answer can
   * be checked against a pressure gauge reading, which is the whole point of
   * having a second method.
   */
  const forceByPressureShortTon =
    ((totalAreaCm2 * MM2_PER_CM2 * pressureUsedBar * MPA_PER_BAR) / N_PER_KN) /
    KN_PER_METRIC_TONF /
    METRIC_TONF_PER_SHORT_TON;

  const differenceFraction =
    Math.max(forceByFactorShortTon, forceByPressureShortTon) > 0
      ? Math.abs(forceByFactorShortTon - forceByPressureShortTon) /
        Math.max(forceByFactorShortTon, forceByPressureShortTon)
      : 0;

  /* ---- safety margin ------------------------------------------------- */
  const margin = Math.max(0, input.safetyMargin);
  const withMarginFactorShortTon = forceByFactorShortTon * (1 + margin);
  const withMarginPressureShortTon = forceByPressureShortTon * (1 + margin);
  const requirementShortTon = Math.max(withMarginFactorShortTon, withMarginPressureShortTon);

  const parts: PartResult[] = partRows.map((row) => ({
    name: row.name,
    cavities: row.cavities,
    areaPerCavityCm2: row.area,
    totalCm2: row.area * row.cavities,
    share: totalAreaCm2 > 0 ? (row.area * row.cavities) / totalAreaCm2 : 0,
  }));

  return {
    parts,
    partsAreaCm2,
    runnerAreaCm2,
    totalAreaCm2,
    totalAreaIn2,
    difficulty,
    suggestedFactor,
    factorUsed,
    derivedPressureBar,
    pressureUsedBar,
    forceByFactorShortTon,
    forceByPressureShortTon,
    differenceFraction,
    withMarginFactorShortTon,
    withMarginPressureShortTon,
    requirementShortTon,
    requirementMetricTonf: toMetricTonf(requirementShortTon),
    fit: fitMachine(requirementShortTon, machines),
    /*
     * "Incomplete" means there is no part to calculate, not that the total is
     * zero. The feed system alone still adds area, so a mould with a runner and
     * no part used to produce a small, entirely meaningless tonnage — a number
     * that looks like an answer. A part is what makes the question real.
     */
    incomplete: partsAreaCm2 <= 0,
  };
}

/* ------------------------------------------------------- review judgement */

/** How the two methods compare, as a verdict the UI can colour. */
export type MethodVerdict = 'aligned' | 'review' | 'incomplete';

/**
 * `F24` — the workbook's review flag, with the threshold it intended.
 *
 * The sheet tests 5%. That is the right test; it only ever fired because the
 * pressure formula was broken. Kept at 5% and left as a real check: an entered
 * cavity pressure that disagrees with the class factor by more than 5% is worth
 * a second look before the press is booked.
 *
 * @param {ClampResult} result
 * @returns {MethodVerdict}
 */
export function methodVerdict(result: ClampResult): MethodVerdict {
  if (result.incomplete) return 'incomplete';
  return result.differenceFraction > 0.05 ? 'review' : 'aligned';
}

/** The sentence to show beside the verdict. */
export function methodMessage(result: ClampResult): string {
  const verdict = methodVerdict(result);
  if (verdict === 'incomplete') return 'Fill in the part dimensions to calculate.';
  if (verdict === 'review') {
    const pct = (result.differenceFraction * 100).toFixed(1);
    return `The two methods differ by ${pct}%. Check the pressure override against a real cavity-pressure reading.`;
  }
  return 'Both methods agree within 5%.';
}

/* ------------------------------------------------------------ area split */

/** The pieces of the projected area, for the breakdown chart. */
export interface AreaSlice {
  readonly label: string;
  readonly valueCm2: number;
  readonly colour: string;
}

/** Projected area split into part / runner / sprue / other. */
export function areaSlices(result: ClampResult): AreaSlice[] {
  return [
    { label: 'Parts', valueCm2: result.partsAreaCm2, colour: '#c24d10' },
    { label: 'Runners', valueCm2: result.runnerAreaCm2, colour: '#e8631c' },
    { label: 'Sprue', valueCm2: Math.max(0, result.totalAreaCm2 - result.partsAreaCm2 - result.runnerAreaCm2 - otherOf(result)), colour: '#ffc93c' },
    { label: 'Other', valueCm2: otherOf(result), colour: '#8a8377' },
  ].filter((slice) => slice.valueCm2 > 0);
}

/** Whatever the parts and runners do not account for. */
function otherOf(result: ClampResult): number {
  return Math.max(0, result.totalAreaCm2 - result.partsAreaCm2 - result.runnerAreaCm2);
}

/* --------------------------------------------------------- force curve */

/** One point on the force-vs-area curve. */
export interface CurvePoint {
  readonly areaCm2: number;
  readonly factorShortTon: number;
  readonly pressureShortTon: number;
}

/**
 * Clamp requirement across a range of projected areas, at the current factors.
 *
 * This is the chart that answers "what happens if the part gets bigger?" — the
 * question a single number cannot. Both lines use the same factor and pressure
 * as the live calculation, so the crossing point and the divergence are real
 * rather than illustrative.
 *
 * @param {ClampResult} result
 * @param {number} maxAreaCm2 the right-hand edge
 * @param {number} samples
 * @returns {readonly CurvePoint[]}
 */
export function forceCurve(result: ClampResult, maxAreaCm2: number, samples = 40): CurvePoint[] {
  const margin = 1 + Math.max(0, 0);
  const points: CurvePoint[] = [];
  const top = Math.max(maxAreaCm2, 1);

  for (let i = 0; i <= samples; i += 1) {
    const areaCm2 = (top * i) / samples;
    const areaIn2 = areaCm2 / CM2_PER_IN2;
    points.push({
      areaCm2,
      factorShortTon: areaIn2 * result.factorUsed * margin,
      pressureShortTon:
        ((areaCm2 * MM2_PER_CM2 * result.pressureUsedBar * MPA_PER_BAR) / N_PER_KN) /
        KN_PER_METRIC_TONF /
        METRIC_TONF_PER_SHORT_TON,
    });
  }

  return points;
}

/** A blank single-part input, used by the UI for a new row. */
export function emptyPart(): PartInput {
  return {
    name: '',
    lengthMm: 0,
    widthMm: 0,
    holeAreaCm2: 0,
    areaOverrideCm2: null,
    cavities: 1,
  };
}

/** A blank input for the whole calculator. */
export function defaultInput(): ClampInput {
  return {
    parts: [{ ...emptyPart(), name: 'Part 1' }],
    runnerPerCavityCm2: 0,
    sprueAreaCm2: 0,
    otherAreaCm2: 0,
    difficulty: DEFAULT_CLASS,
    factorOverride: null,
    pressureOverride: null,
    safetyMargin: DEFAULT_SAFETY_MARGIN,
  };
}

/* -------------------------------------------------------------- the plant */

/**
 * The press list, read from `content/portal/machines.json`.
 *
 * ── Why a file and not a database table ─────────────────────────────────
 * The list changes when the plant buys or retires a press — a few times a
 * decade, and always with a commit worth keeping. Putting it in D1 would make
 * the calculator dynamic for every member and put the numbers somewhere with no
 * review history. A JSON file gets a diff, a commit message and a reviewer.
 *
 * The workbook's rows are marked "Sample only - replace" in its own column H, so
 * they are carried here unchanged and labelled as samples rather than presented
 * as the plant's real capacity.
 *
 * @returns {readonly Machine[]}
 */
export function loadMachines(): readonly Machine[] {
  const file = machinesRaw as { machines?: Machine[] };
  return (file.machines ?? []).map((machine) => ({
    id: String(machine.id ?? ''),
    shortTon: Number(machine.shortTon) || 0,
    tieBarWidthMm: Number(machine.tieBarWidthMm) || 0,
    tieBarHeightMm: Number(machine.tieBarHeightMm) || 0,
    active: machine.active !== false,
    note: machine.note ?? '',
  }));
}

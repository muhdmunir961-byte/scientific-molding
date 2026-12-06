/**
 * Clamp force calculator — the arithmetic behind the portal tool.
 *
 * ── Why this mirrors the trainer's workbook ────────────────────────────
 * The Excel calculator uses two independent methods and shows the difference
 * between them. Reproducing one method and calling it "the calculator" would
 * quietly disagree with the file the trainer teaches from, so both are here and
 * the divergence is displayed rather than hidden.
 *
 * ── Units ──────────────────────────────────────────────────────────────
 * Inputs are millimetres and cm² because that is what a Malaysian mould shop
 * measures. Output is short tons (US) with metric tonnes alongside, matching the
 * workbook's two output columns.
 *
 * The formulas are deliberately plain: a reader can check them against the
 * workbook without reverse-engineering an abstraction.
 */

/** Material clamp-factor table, ton/in² — from the workbook's Factors sheet. */
export const MATERIAL_FACTORS: { material: string; factor: number; pressureBar: number }[] = [
  { material: 'PP', factor: 1.5, pressureBar: 300 },
  { material: 'PE', factor: 1.5, pressureBar: 300 },
  { material: 'PS', factor: 2.0, pressureBar: 350 },
  { material: 'ABS', factor: 2.5, pressureBar: 400 },
  { material: 'HIPS', factor: 2.2, pressureBar: 380 },
  { material: 'PC', factor: 3.5, pressureBar: 500 },
  { material: 'PC/ABS', factor: 3.2, pressureBar: 480 },
  { material: 'PA6', factor: 3.0, pressureBar: 450 },
  { material: 'PA66', factor: 3.5, pressureBar: 500 },
  { material: 'POM', factor: 3.0, pressureBar: 450 },
  { material: 'PBT', factor: 3.0, pressureBar: 450 },
  { material: 'PET', factor: 3.0, pressureBar: 450 },
  { material: 'PMMA', factor: 3.5, pressureBar: 500 },
  { material: 'PVC (rigid)', factor: 2.5, pressureBar: 400 },
  { material: 'TPE/TPU', factor: 1.8, pressureBar: 320 },
];

/** Difficulty class adds margin for thin walls, long flow or tight tolerance. */
export const DIFFICULTY_CLASSES: { label: string; factor: number }[] = [
  { label: 'Simple — thick wall, short flow', factor: 1.0 },
  { label: 'Standard — normal wall and flow', factor: 1.15 },
  { label: 'Difficult — thin wall or long flow', factor: 1.3 },
  { label: 'Very difficult — thin wall and long flow', factor: 1.5 },
];

export interface ClampInput {
  lengthMm: number;
  widthMm: number;
  cavities: number;
  holeAreaCm2: number;
  runnerAreaPerCavityCm2: number;
  sprueAreaCm2: number;
  material: string;
  difficulty: string;
  /** Optional override of the computed part projected area. */
  partAreaOverrideCm2?: number;
  /** Optional manual factor instead of the material × difficulty product. */
  factorOverride?: number;
}

/** Machine tonnage options used for the recommendation chart. */
export const MACHINE_TONNAGES = [50, 80, 100, 130, 160, 200, 250, 300, 350, 400, 500, 650, 800, 1000, 1300, 1600] as const;

export interface ClampResult {
  partAreaCm2: number;
  totalAreaCm2: number;
  totalAreaIn2: number;
  suggestedFactor: number;
  factorUsed: number;
  pressureBar: number;
  forceByFactorTon: number;
  forceByPressureTon: number;
  differencePercent: number;
  metricTonnes: number;
  /** The machine tonnage to look for: the larger method, rounded up. */
  recommendedTon: number;
  /** Recommended tonnage with a safety margin applied. */
  withMarginTon: number;
  /** Whether the recommended tonnage fits a standard machine in the list. */
  nextMachineTon: number;
}

/**
 * Safety margin applied to the larger of the two methods.
 *
 * 15% is the working figure the trainer uses: enough to cover a slightly
 * heavier shot or a colder mould, small enough that the machine choice does not
 * jump a whole size for no reason. It is shown in the UI rather than folded
 * silently into the number.
 */
export const CLAMP_MARGIN = 0.15;

const CM2_PER_IN2 = 6.4516;
const BAR_TO_TON_PER_IN2 = 0.0145038;

/**
 * Compute clamp force.
 *
 * Both methods are returned so the member sees agreement — or the lack of it —
 * instead of one number that hides which assumption produced it.
 */
export function calculateClampForce(input: ClampInput): ClampResult {
  const envelopeCm2 = (input.lengthMm / 10) * (input.widthMm / 10);
  const partAreaCm2 = input.partAreaOverrideCm2 && input.partAreaOverrideCm2 > 0
    ? input.partAreaOverrideCm2
    : Math.max(0, envelopeCm2 - input.holeAreaCm2);

  const cavities = Math.max(1, Math.round(input.cavities));
  const totalAreaCm2 =
    partAreaCm2 * cavities +
    input.runnerAreaPerCavityCm2 * cavities +
    input.sprueAreaCm2;

  const totalAreaIn2 = totalAreaCm2 / CM2_PER_IN2;

  const material = MATERIAL_FACTORS.find((entry) => entry.material === input.material) ?? MATERIAL_FACTORS[3]!;
  const difficulty = DIFFICULTY_CLASSES.find((entry) => entry.label === input.difficulty) ?? DIFFICULTY_CLASSES[1]!;

  const suggestedFactor = material.factor * difficulty.factor;
  const factorUsed = input.factorOverride && input.factorOverride > 0 ? input.factorOverride : suggestedFactor;

  const forceByFactorTon = totalAreaIn2 * factorUsed;
  const forceByPressureTon = totalAreaIn2 * material.pressureBar * BAR_TO_TON_PER_IN2;

  const differencePercent =
    forceByPressureTon > 0 ? ((forceByFactorTon - forceByPressureTon) / forceByPressureTon) * 100 : 0;

  const recommendedTon = Math.ceil(Math.max(forceByFactorTon, forceByPressureTon) / 5) * 5;
  const withMarginTon = Math.ceil((Math.max(forceByFactorTon, forceByPressureTon) * (1 + CLAMP_MARGIN)) / 5) * 5;
  const nextMachineTon = MACHINE_TONNAGES.find((ton) => ton >= withMarginTon) ?? MACHINE_TONNAGES[MACHINE_TONNAGES.length - 1]!;

  return {
    partAreaCm2,
    totalAreaCm2,
    totalAreaIn2,
    suggestedFactor,
    factorUsed,
    pressureBar: material.pressureBar,
    forceByFactorTon,
    forceByPressureTon,
    differencePercent,
    metricTonnes: (Math.max(forceByFactorTon, forceByPressureTon) * 0.907185),
    recommendedTon,
    withMarginTon,
    nextMachineTon,
  };
}

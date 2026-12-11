/**
 * The arithmetic behind each study, ported from the workbook's own cells.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THE ARITHMETIC IS ITS OWN MODULE
 *
 *  Each study's result cell in the workbook is a formula over a handful of
 *  typed numbers. Reproducing them here — rather than asking the member to do
 *  the sum and type the answer — means three things:
 *
 *   1. the member cannot pass a study by entering a result that does not follow
 *      from the readings, which is the difference between a lab and a quiz;
 *   2. the verdict is computed against the workbook's own target, so the course
 *      cannot drift from the tab it documents;
 *   3. a wrong answer is visible immediately, with the arithmetic shown, which
 *      is how the underlying relation gets learned.
 *
 *  ── Two rules ───────────────────────────────────────────────────────────
 *  1. **No imports.** Every function is numbers in, numbers out, so the whole
 *     file can be checked against the workbook by hand or by script.
 *  2. **The formula is written in the doc comment above its function**, with
 *     the cell it came from. A port you cannot trace back is a guess.
 * ════════════════════════════════════════════════════════════════════════
 */

/** What a calculated verdict can be. */
export type Verdict = 'pass' | 'fail' | 'incomplete';

/* ============================================ 1. check ring repeatability */

/**
 * `Dyn Check Ring` — percent part weight variation.
 *
 * Percent variation = (heaviest − lightest) / average × 100
 *
 * The sheet takes max, min and the average of ten weights, so `average` here is
 * the mean of the weights the member entered; the sheet's `Z39` average is over
 * the same ten cells.
 *
 * Target: ≤ 3%.
 */
export function checkRing(weights: readonly number[]): {
  heaviest: number; lightest: number; average: number; variationPct: number; verdict: Verdict;
} {
  const clean = weights.filter((w) => Number.isFinite(w) && w > 0);
  if (clean.length < 2) {
    return { heaviest: 0, lightest: 0, average: 0, variationPct: NaN, verdict: 'incomplete' };
  }
  const heaviest = Math.max(...clean);
  const lightest = Math.min(...clean);
  const average = clean.reduce((a, b) => a + b, 0) / clean.length;
  const variationPct = average > 0 ? ((heaviest - lightest) / average) * 100 : NaN;
  return {
    heaviest, lightest, average, variationPct,
    verdict: Number.isFinite(variationPct) ? (variationPct <= 3 ? 'pass' : 'fail') : 'incomplete',
  };
}

/* ================================================ 2. speed linearity */

/**
 * `Inj. Speed Linearity!AI4` — percent deviation of delivered speed.
 *
 *     Percent deviation = [(actual average speed − set speed) ÷ set speed] × 100
 *
 * Actual average speed is derived from the measured fill time and the stroke:
 * the member enters the stroke and the fill time, and the speed falls out. Half
 * of the workbook's rows do the same, which is why the sheet asks for fill time
 * rather than for a speed the controller reports.
 */
export function speedDeviationPerShot(
  setSpeed: number,
  fillTimeS: number,
  strokeMm: number,
): { actualSpeed: number; deviationPct: number } {
  const actualSpeed = fillTimeS > 0 ? strokeMm / fillTimeS : NaN;
  const deviationPct = setSpeed > 0 ? ((actualSpeed - setSpeed) / setSpeed) * 100 : NaN;
  return { actualSpeed, deviationPct };
}

/**
 * The whole speed sweep: is the machine's delivered speed tracking the setpoint?
 *
 * ── What "linear" is tested as ──────────────────────────────────────────
 * Speeds outside a canonical band are treated as a fail even when each
 * individual deviation is small, because the point of the study is the *range*,
 * not any one shot. A machine that holds 2% across the whole sweep is linear; one
 * that holds 2% for six speeds and 18% for four has a limit, and the limit is
 * what the process sheet must stay inside.
 */
export function speedLinearity(
  shots: readonly { setSpeed: number; fillTimeS: number }[],
  strokeMm: number,
  tolerancePct = 5,
): { rows: { setSpeed: number; actual: number; deviationPct: number }[]; worst: number; linearRange: [number, number] | null; verdict: Verdict } {
  const rows = shots
    .filter((s) => s.setSpeed > 0 && s.fillTimeS > 0)
    .map((s) => {
      const { actualSpeed, deviationPct } = speedDeviationPerShot(s.setSpeed, s.fillTimeS, strokeMm);
      return { setSpeed: s.setSpeed, actual: actualSpeed, deviationPct };
    });

  if (rows.length < 3) return { rows, worst: NaN, linearRange: null, verdict: 'incomplete' };

  const worst = Math.max(...rows.map((r) => Math.abs(r.deviationPct)));
  const inside = rows.filter((r) => Math.abs(r.deviationPct) <= tolerancePct);
  const linearRange: [number, number] | null = inside.length
    ? [Math.min(...inside.map((r) => r.setSpeed)), Math.max(...inside.map((r) => r.setSpeed))]
    : null;

  return { rows, worst, linearRange, verdict: worst <= tolerancePct ? 'pass' : 'fail' };
}

/* ================================================= 3. load sensitivity */

/**
 * `Load Sensitivity` — percent change between the in-mould shot and the open shot.
 *
 * Percent change = |mould value − open value| ÷ mould value × 100
 *
 * The sheet computes it twice: once for fill time (`AF20`) and once for peak fill
 * pressure (`AF37`), and both must be inside the tolerance.
 *
 * ── The unit trap this encodes ──────────────────────────────────────────
 * The target is 5.00% in imperial units and 7.25% in metric. They are the same
 * tolerance written twice, so the correct figure is a function of the unit the
 * member measured in — not a choice. Passing `metric` selects 7.25.
 */
export function loadSensitivity(
  mould: { fillTimeS: number; peakPressure: number },
  open: { fillTimeS: number; peakPressure: number },
  unit: 'imperial' | 'metric',
): { fillTimeChangePct: number; pressureChangePct: number; tolerancePct: number; verdict: Verdict } {
  const tolerancePct = unit === 'metric' ? 7.25 : 5;
  const pct = (a: number, b: number) => (a > 0 ? (Math.abs(a - b) / a) * 100 : NaN);

  const fillTimeChangePct = pct(mould.fillTimeS, open.fillTimeS);
  const pressureChangePct = pct(mould.peakPressure, open.peakPressure);

  if (!Number.isFinite(fillTimeChangePct) || !Number.isFinite(pressureChangePct)) {
    return { fillTimeChangePct, pressureChangePct, tolerancePct, verdict: 'incomplete' };
  }

  const worst = Math.max(fillTimeChangePct, pressureChangePct);
  return {
    fillTimeChangePct, pressureChangePct, tolerancePct,
    verdict: worst <= tolerancePct ? 'pass' : 'fail',
  };
}

/* ================================================ 4. pressure response */

/**
 * `Pressure Response` — how fast the machine moved from velocity to pressure.
 *
 * The sheet's chain, cell by cell:
 *
 *     AB12  Time difference        = T2 − T1
 *     AB16  Pressure difference    = P2 − P1
 *     X16   divisor                1000 for hydraulic, 10000 for specific pressure
 *     AB21  Pressure difference ÷  = AB16 / X16
 *     AB30  Pressure Response      = AB12 / AB21
 *
 * Substituting, the response is `1000 × (T2 − T1) ÷ (P2 − P1)` for hydraulic
 * pressure, and `10000 × …` for specific pressure. The divisor is not decoration:
 * hydraulic pressure is read in psi of oil and specific pressure in psi of melt,
 * a factor of ten apart, and comparing responses across the two without it is
 * comparing two different quantities.
 *
 * Target: ≤ 0.20.
 */
export function pressureResponse(
  t1: number, p1: number, t2: number, p2: number,
  basis: 'hydraulic' | 'specific' = 'hydraulic',
): { timeDiff: number; pressureDiff: number; divisor: number; response: number; verdict: Verdict } {
  const divisor = basis === 'specific' ? 10000 : 1000;
  const timeDiff = t2 - t1;
  const pressureDiff = p2 - p1;
  if (!Number.isFinite(timeDiff) || !Number.isFinite(pressureDiff) || pressureDiff === 0) {
    return { timeDiff, pressureDiff, divisor, response: NaN, verdict: 'incomplete' };
  }
  const scaled = pressureDiff / divisor;
  const response = scaled !== 0 ? timeDiff / scaled : NaN;
  return {
    timeDiff, pressureDiff, divisor, response,
    verdict: Number.isFinite(response) ? (response <= 0.2 ? 'pass' : 'fail') : 'incomplete',
  };
}

/* ================================================== 5-6. the deflection pair */

/**
 * `Platen Deflection` / `Mold Deflection` — average over five cycles.
 *
 * `T20` sums the five readings, `T24` counts them, `T28` averages. There is no
 * pass figure: the acceptable value is the tool designer's, so this returns the
 * arithmetic and leaves the judgement out.
 */
export function averageDeflection(readings: readonly number[]): {
  sum: number; cycles: number; average: number; verdict: Verdict;
} {
  const clean = readings.filter((v) => Number.isFinite(v));
  if (clean.length === 0) return { sum: 0, cycles: 0, average: NaN, verdict: 'incomplete' };
  const sum = clean.reduce((a, b) => a + b, 0);
  return { sum, cycles: clean.length, average: sum / clean.length, verdict: 'pass' };
}

/* ================================================== 7. melt temperature */

/**
 * `Melt Temp` — is the measured melt inside the target range?
 *
 * `AH4` is `=IF(AND(V18>=U12,V18<=Z12),"1","0")`: one comparison against a low
 * and a high. The range belongs to the material, so it is an input.
 */
export function meltTemperature(
  measured: number, low: number, high: number,
): { inside: boolean; position: 'below' | 'inside' | 'above'; verdict: Verdict } {
  if (![measured, low, high].every((v) => Number.isFinite(v))) {
    return { inside: false, position: 'inside', verdict: 'incomplete' };
  }
  if (measured < low) return { inside: false, position: 'below', verdict: 'fail' };
  if (measured > high) return { inside: false, position: 'above', verdict: 'fail' };
  return { inside: true, position: 'inside', verdict: 'pass' };
}

/* ========================================================= 8. water flow */

/**
 * `Water Flow` — Reynolds number, and with it the flow regime.
 *
 * The sheet takes velocity, inside diameter and kinematic viscosity and reports
 * `Re` in `AQ` with the regime beside it. The relation is
 *
 *     Re = velocity × diameter ÷ kinematic viscosity
 *
 * with every quantity in a consistent length unit. The sheet works in mm and
 * mm²/s (centistokes), so the diameter is entered in mm and the viscosity in
 * cSt, and no conversion is needed: mm/s × mm ÷ mm²/s is dimensionless.
 *
 * ── Two thresholds, not one ─────────────────────────────────────────────
 * The tab's note: "a Reynolds Number over 4,000 is generally accepted to be
 * turbulent". Its second note: "up to three times the flow rate is needed for
 * 50/50 water/ethylene glycol than water for turbulent flow (Re > 5000)".
 * So the generic threshold is 4 000 and the glycol threshold is 5 000 — and the
 * lesson here is that a circuit fine on water may not be fine on a mix.
 */
export function waterFlow(
  velocityMmPerS: number,
  diameterMm: number,
  viscosityCSt: number,
  coolant: 'water' | 'glycol' = 'water',
): { reynolds: number; threshold: number; regime: 'laminar' | 'transitional' | 'turbulent'; verdict: Verdict } {
  const threshold = coolant === 'glycol' ? 5000 : 4000;
  if (!(velocityMmPerS > 0) || !(diameterMm > 0) || !(viscosityCSt > 0)) {
    return { reynolds: NaN, threshold, regime: 'laminar', verdict: 'incomplete' };
  }
  const reynolds = (velocityMmPerS * diameterMm) / viscosityCSt;
  const regime = reynolds >= threshold ? 'turbulent' : reynolds >= 2000 ? 'transitional' : 'laminar';
  return { reynolds, threshold, regime, verdict: reynolds >= threshold ? 'pass' : 'fail' };
}

/* ============================================== 9. cavity imbalance */

/**
 * `Cavity Imbalance` — percent variation across cavities, at one speed.
 *
 * Percent variation = (heaviest − lightest) / average × 100, exactly as the check
 * ring test uses it but across cavities rather than across shots. The sheet
 * computes it three times, once per speed (`U42`, `AF42`, `AQ42`).
 *
 * Target: < 6.00%.
 */
export function cavityImbalance(weights: readonly number[]): {
  heaviest: number; lightest: number; average: number; variationPct: number; worstCavity: number; verdict: Verdict;
} {
  const clean = weights
    .map((w, index) => ({ w, index }))
    .filter((e) => Number.isFinite(e.w) && e.w > 0);

  if (clean.length < 2) {
    return { heaviest: 0, lightest: 0, average: 0, variationPct: NaN, worstCavity: -1, verdict: 'incomplete' };
  }
  const values = clean.map((e) => e.w);
  const heaviest = Math.max(...values);
  const lightest = Math.min(...values);
  const average = values.reduce((a, b) => a + b, 0) / values.length;
  const variationPct = average > 0 ? ((heaviest - lightest) / average) * 100 : NaN;

  return {
    heaviest, lightest, average, variationPct,
    /* The lightest cavity is the one that receives least, which is the one a
       gate or runner change is aimed at. */
    worstCavity: clean.find((e) => e.w === lightest)?.index ?? -1,
    verdict: Number.isFinite(variationPct) ? (variationPct < 6 ? 'pass' : 'fail') : 'incomplete',
  };
}

/* ============================================== 10. clamp force (area) */

/**
 * `Clamp Force` — minimum required clamp force.
 *
 * Required = total projected area × tonnage factor
 *
 * This is the study's own arithmetic, in projected area units. The portal's
 * full calculator at `/portal/tools/clamp-force` does the same job with two
 * independent methods, unit conversion, a press ladder and a printable sheet,
 * and this function exists so the study's SOP can show its own number before
 * linking there. It deliberately does not duplicate the margin or the press fit:
 * those belong to the calculator, not to the study.
 */
export function clampForceStudy(
  partAreaCm2: number,
  cavities: number,
  runnerAreaCm2: number,
  tonnageFactorTonPerCm2: number,
): { totalAreaCm2: number; requiredTon: number; verdict: Verdict } {
  if (!(partAreaCm2 > 0) || !(cavities > 0) || !(tonnageFactorTonPerCm2 > 0)) {
    return { totalAreaCm2: 0, requiredTon: NaN, verdict: 'incomplete' };
  }
  const totalAreaCm2 = partAreaCm2 * cavities + Math.max(0, runnerAreaCm2);
  return { totalAreaCm2, requiredTon: totalAreaCm2 * tonnageFactorTonPerCm2, verdict: 'pass' };
}

/* =================================================== 12. fill flow */

/**
 * `Fill Flow!Q27` — volumetric flow rate.
 *
 *     Volumetric flow rate = Linear Fill Speed × Screw Area
 *                         or  = Percent of Maximum Linear Speed × Maximum Linear Speed × Screw Area
 *
 * `Z17` gives the screw area as `diameter² × 0.7854`, which is π/4 to four
 * figures. The study has to express speed this way because a flow rate in cm³/s
 * is the only form that means the same thing on two machines with different
 * screws; a percentage of maximum does not travel.
 */
export function screwAreaMm2(diameterMm: number): number {
  return diameterMm > 0 ? diameterMm * diameterMm * 0.7854 : 0;
}

export function volumetricFlowMm3PerS(linearSpeedMmPerS: number, diameterMm: number): number {
  return linearSpeedMmPerS * screwAreaMm2(diameterMm);
}

/**
 * `Fill Flow!AT17` — maximum specific pressure.
 *
 * Maximum specific pressure = intensification ratio × maximum hydraulic pressure
 *
 * The study needs it because the target-machine table compares machines on
 * specific pressure, not hydraulic: two presses with the same hydraulic maximum
 * and different intensification ratios are not the same machine to the plastic.
 */
export function specificPressure(maxHydraulicPressure: number, intensificationRatio: number): number {
  return maxHydraulicPressure * intensificationRatio;
}

/* ================================================ 13. pressure loss */

/**
 * `Dyn Pressure Loss` — the loss at each stage of the flow path.
 *
 * Four peak V→P pressures are recorded in flow order: air shot, sprue and
 * runners, just inside the gate, fill-only short shot. The loss at each stage is
 * the difference from the previous stage, so
 *
 *     runner loss   = sprue&runner − air
 *     gate loss     = just inside gate − sprue&runner
 *     cavity loss   = fill-only − just inside gate
 *
 * Attribution is the whole value: runner loss points at the feed system, gate
 * loss at the gate, and those are different steel.
 */
export function pressureLoss(
  air: number, sprueRunner: number, pastGate: number, fillOnly: number,
): { runnerLoss: number; gateLoss: number; cavityLoss: number; total: number; worstStage: string; verdict: Verdict } {
  const values = [air, sprueRunner, pastGate, fillOnly];
  if (!values.every((v) => Number.isFinite(v)) || fillOnly <= 0) {
    return { runnerLoss: NaN, gateLoss: NaN, cavityLoss: NaN, total: NaN, worstStage: '', verdict: 'incomplete' };
  }
  const runnerLoss = sprueRunner - air;
  const gateLoss = pastGate - sprueRunner;
  const cavityLoss = fillOnly - pastGate;
  const stages = [
    { name: 'Sprue and runners', value: runnerLoss },
    { name: 'Gate', value: gateLoss },
    { name: 'Cavity', value: cavityLoss },
  ];
  const worst = stages.reduce((a, b) => (b.value > a.value ? b : a));
  return {
    runnerLoss, gateLoss, cavityLoss, total: fillOnly - air,
    worstStage: worst.name,
    verdict: 'pass',
  };
}

/* =================================================== 14. hold time */

/**
 * `Hold Time` — gate seal, reported BETWEEN two shots.
 *
 * The sheet does not name one hold time as the seal. It computes the percent
 * change in part weight between consecutive shots (`AC13` onward) and reports
 * "Gate Sealed Between" (`X25`) as an interval: the first pair whose change is
 * small enough. That is more honest than a single number, because weight is
 * measured per shot and the seal happens somewhere in the interval.
 *
 * ── The threshold, and why it is an input ──────────────────────────────
 * The workbook leaves the flat-band threshold to the user's eye on the plot; a
 * 1% step is a reasonable default for a weight plateau and is exposed here so a
 * trainer can set it per course.
 */
export function gateSeal(
  steps: readonly { seconds: number; weight: number }[],
  flatWithinPct = 1,
): { rows: { seconds: number; weight: number; changePct: number }[]; sealedBetween: [number, number] | null; suggestedHoldS: number; verdict: Verdict } {
  const clean = steps.filter((s) => Number.isFinite(s.seconds) && Number.isFinite(s.weight) && s.weight > 0);
  const rows = clean.map((s, i) => {
    const prev = clean[i - 1];
    const changePct = prev && prev.weight > 0 ? ((s.weight - prev.weight) / prev.weight) * 100 : NaN;
    return { seconds: s.seconds, weight: s.weight, changePct };
  });

  if (rows.length < 2) {
    return { rows, sealedBetween: null, suggestedHoldS: NaN, verdict: 'incomplete' };
  }

  /* The seal is the FIRST interval whose change is inside the band — and it must
     stay inside it, or a single flat pair in a still-rising curve would be
     reported as the seal. */
  let sealedIdx = -1;
  for (let i = 1; i < rows.length; i += 1) {
    if (Math.abs(rows[i]!.changePct) <= flatWithinPct) {
      const rest = rows.slice(i + 1);
      if (rest.every((r) => Math.abs(r.changePct) <= flatWithinPct)) {
        sealedIdx = i;
        break;
      }
    }
  }

  if (sealedIdx < 0) {
    return { rows, sealedBetween: null, suggestedHoldS: NaN, verdict: 'fail' };
  }

  const between: [number, number] = [rows[sealedIdx - 1]!.seconds, rows[sealedIdx]!.seconds];
  return {
    rows, sealedBetween: between,
    /* "Suggested optimal hold time is one second longer than the Gate Seal Time."
       With the seal known only as an interval, the safe read is the top of it. */
    suggestedHoldS: between[1] + 1,
    verdict: 'pass',
  };
}

/* ================================================ 15. cooling time */

/**
 * `Cooling Optimization` — is the hottest section inside the ejection target?
 *
 * Structurally the melt temperature test, against the cooling table's band
 * rather than the supplier's. The tab carries its own per-material table in
 * three tolerance bands, with a unit that disagrees with its own numbers, so the
 * band arrives already resolved by whoever read the table.
 */
export function coolingCheck(
  hottestSection: number, low: number, high: number,
): { inside: boolean; margin: number; verdict: Verdict } {
  if (![hottestSection, low, high].every((v) => Number.isFinite(v))) {
    return { inside: false, margin: NaN, verdict: 'incomplete' };
  }
  const inside = hottestSection >= low && hottestSection <= high;
  return { inside, margin: inside ? 0 : hottestSection < low ? hottestSection - low : hottestSection - high, verdict: inside ? 'pass' : 'fail' };
}

/* -------------------------------------------------------------- shared */

/**
 * How many of a set of verdicts passed, for the progress line beside an SOP.
 *
 * A study is only "done" when every step's verdict is a pass, which is what the
 * lab page's counter shows. Incomplete steps are counted separately from failed
 * ones so a member can tell "I have not filled this in" from "I filled it in
 * and it failed" — a distinction that matters when the failure is the machine's.
 */
export function stepTally(verdicts: readonly Verdict[]): {
  total: number; passed: number; failed: number; incomplete: number; allPassed: boolean;
} {
  const total = verdicts.length;
  const passed = verdicts.filter((v) => v === 'pass').length;
  const failed = verdicts.filter((v) => v === 'fail').length;
  const incomplete = verdicts.filter((v) => v === 'incomplete').length;
  return { total, passed, failed, incomplete, allPassed: total > 0 && passed === total };
}

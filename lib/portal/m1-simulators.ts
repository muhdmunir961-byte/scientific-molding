/**
 * The simulator for each study: which readings go in, what comes out.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHAT THIS IS
 *
 *  Every study in the workbook asks the member to type a handful of measured
 *  numbers into a table and read a result cell. This module describes those
 *  tables — the fields, their units, and which `m1-calc` function turns them
 *  into the sheet's answer — so one component can render all fifteen.
 *
 *  ── Why the fields are data and not JSX ─────────────────────────────────
 *  A simulator written as bespoke JSX per study is fifteen screens that drift
 *  from each other: fifteen field styles, fifteen ways of showing a fail. As
 *  data they render identically, and adding a study is adding a record.
 *
 *  ── What the simulator is NOT ───────────────────────────────────────────
 *  It is not a stand-in for the machine. It reproduces the workbook's arithmetic
 *  on readings the member takes on a real press. A study that cannot be done
 *  without a weigh scale still cannot be done here — it can only be *recorded*
 *  here. The SOP is where the doing lives, and the two are separate tabs for
 *  exactly that reason.
 * ════════════════════════════════════════════════════════════════════════
 */

import {
  averageDeflection,
  cavityImbalance,
  checkRing,
  clampForceStudy,
  coolingCheck,
  gateSeal,
  loadSensitivity,
  meltTemperature,
  pressureLoss,
  pressureResponse,
  screwAreaMm2,
  specificPressure,
  speedLinearity,
  stepTally,
  volumetricFlowMm3PerS,
  waterFlow,
  type Verdict,
} from './m1-calc';

/** One numeric input in a simulator. */
export interface SimField {
  readonly id: string;
  readonly label: string;
  readonly unit?: string;
  readonly placeholder?: string;
  /** Values that are one of a fixed set render as a list rather than a number. */
  readonly options?: readonly { readonly value: string; readonly label: string }[];
}

/** One line of working, shown under the headline so the answer is checkable. */
export interface SimRow {
  readonly label: string;
  readonly value: string;
  readonly tone?: Verdict | 'muted';
}

/** What the member sees after typing. */
export interface SimResult {
  readonly headline: string;
  readonly unit: string;
  readonly tone: Verdict;
  readonly verdict: string;
  readonly rows: readonly SimRow[];
  readonly note?: string;
}

/** One study's simulator. */
export interface SimSpec {
  readonly study: string;
  readonly intro: string;
  readonly fields: readonly SimField[];
  readonly compute: (values: Record<string, string>) => SimResult;
}

/* ---------------------------------------------------------------- helpers */

const num = (values: Record<string, string>, id: string): number => {
  const raw = values[id];
  if (raw === undefined || raw.trim() === '') return NaN;
  return Number(raw);
};

const filled = (values: Record<string, string>, id: string): boolean => {
  const raw = values[id];
  return raw !== undefined && raw.trim() !== '';
};

const fx = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : '—';

const verdictLine = (verdict: Verdict, pass: string, fail: string): string =>
  verdict === 'pass' ? pass : verdict === 'fail' ? fail : 'Fill in the readings to calculate.';

/** Repeated weight fields, for the studies that weigh ten shots or N cavities. */
const weights = (count: number, prefix = 'w', unit = 'g'): SimField[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `${prefix}${i + 1}`,
    label: `${prefix === 'w' ? 'Shot' : 'Cavity'} ${i + 1}`,
    unit,
  }));

const readWeights = (values: Record<string, string>, count: number, prefix = 'w'): number[] =>
  Array.from({ length: count }, (_, i) => num(values, `${prefix}${i + 1}`)).filter((v) => Number.isFinite(v) && v > 0);

/* ================================================================ the specs */

export const SIMULATORS: readonly SimSpec[] = [
  {
    study: 'check-ring-repeatability',
    intro:
      'Enter the ten fill-only shot weights. The sheet takes the heaviest, the lightest and the average, and reports their spread as a percentage of the average.',
    fields: weights(10),
    compute: (values) => {
      const result = checkRing(readWeights(values, 10));
      return {
        headline: fx(result.variationPct, 2),
        unit: '% variation',
        tone: result.verdict,
        verdict: verdictLine(
          result.verdict,
          'Inside 3%. The instrument every other weight study depends on can be trusted.',
          'Above 3%. Every weight downstream of this machine carries the same error — fix the ring before trusting another study.',
        ),
        rows: [
          { label: 'Heaviest', value: `${fx(result.heaviest, 2)} g` },
          { label: 'Lightest', value: `${fx(result.lightest, 2)} g` },
          { label: 'Average', value: `${fx(result.average, 3)} g` },
          { label: 'Spread', value: `${fx(result.heaviest - result.lightest, 3)} g` },
        ],
        note: '(heaviest − lightest) ÷ average × 100.',
      };
    },
  },
  {
    study: 'injection-speed-linearity',
    intro:
      'Enter the stroke and, for each speed, the set speed and the measured fill time. Delivered speed is stroke ÷ fill time; the deviation is against the setpoint.',
    fields: [
      { id: 'stroke', label: 'Stroke', unit: 'mm' },
      ...Array.from({ length: 4 }, (_, i) => [
        { id: `s${i + 1}`, label: `Set speed ${i + 1}`, unit: 'mm/s' },
        { id: `t${i + 1}`, label: `Fill time ${i + 1}`, unit: 's' },
      ]).flat(),
    ],
    compute: (values) => {
      const stroke = num(values, 'stroke');
      const shots = Array.from({ length: 4 }, (_, i) => ({
        setSpeed: num(values, `s${i + 1}`),
        fillTimeS: num(values, `t${i + 1}`),
      }));
      const result = speedLinearity(shots, stroke);
      return {
        headline: fx(result.worst, 1),
        unit: '% worst deviation',
        tone: result.verdict,
        verdict: verdictLine(
          result.verdict,
          `Linear inside ${result.linearRange?.[0] ?? '—'}–${result.linearRange?.[1] ?? '—'} mm/s. Process sheets stay inside that window.`,
          'Outside the linear range. A speed setpoint the machine cannot deliver is not a process setting.',
        ),
        rows: result.rows.map((row) => ({
          label: `${fx(row.setSpeed, 0)} set → ${fx(row.actual, 0)} actual`,
          value: `${fx(row.deviationPct, 1)}%`,
          tone: Math.abs(row.deviationPct) <= 5 ? 'pass' : 'fail',
        })),
        note: 'Actual speed = stroke ÷ fill time. Deviation = (actual − set) ÷ set × 100.',
      };
    },
  },
  {
    study: 'load-sensitivity',
    intro:
      'Enter the in-mould shot and the open (purge plate) shot at the same speed. Both fill time and peak pressure must move by less than the tolerance for the unit system you measured in.',
    fields: [
      { id: 'unit', label: 'Units', options: [{ value: 'imperial', label: 'Imperial (±5.00%)' }, { value: 'metric', label: 'Metric (±7.25%)' }] },
      { id: 'mFill', label: 'Mould fill time', unit: 's' },
      { id: 'mPres', label: 'Mould peak pressure', unit: 'bar' },
      { id: 'aFill', label: 'Open fill time', unit: 's' },
      { id: 'aPres', label: 'Open peak pressure', unit: 'bar' },
    ],
    compute: (values) => {
      const unit = values.unit === 'metric' ? 'metric' : 'imperial';
      const result = loadSensitivity(
        { fillTimeS: num(values, 'mFill'), peakPressure: num(values, 'mPres') },
        { fillTimeS: num(values, 'aFill'), peakPressure: num(values, 'aPres') },
        unit,
      );
      return {
        headline: fx(Math.max(result.fillTimeChangePct, result.pressureChangePct), 2),
        unit: `% worst change (tol ${result.tolerancePct}%)`,
        tone: result.verdict,
        verdict: verdictLine(
          result.verdict,
          'Inside tolerance. The machine holds its process when the load changes.',
          'Outside tolerance. A hotter mould or a new lot will move this process, and the machine will not hold it.',
        ),
        rows: [
          { label: 'Fill time change', value: `${fx(result.fillTimeChangePct, 2)}%` },
          { label: 'Peak pressure change', value: `${fx(result.pressureChangePct, 2)}%` },
          { label: 'Tolerance for these units', value: `${result.tolerancePct}%` },
        ],
        note: 'Change = |mould − open| ÷ mould × 100, computed for both fill time and pressure.',
      };
    },
  },
  {
    study: 'pressure-response',
    intro:
      'Enter T1/P1 at transfer and T2/P2 where hold becomes stable. The response is the time taken divided by the pressure moved, with the workbook’s 1 000 (hydraulic) or 10 000 (specific) divisor.',
    fields: [
      { id: 'basis', label: 'Pressure basis', options: [{ value: 'hydraulic', label: 'Hydraulic' }, { value: 'specific', label: 'Specific (melt)' }] },
      { id: 't1', label: 'T1 at transfer', unit: 's' },
      { id: 'p1', label: 'P1 at transfer', unit: 'psi' },
      { id: 't2', label: 'T2 hold stable', unit: 's' },
      { id: 'p2', label: 'P2 hold stable', unit: 'psi' },
    ],
    compute: (values) => {
      const basis = values.basis === 'specific' ? 'specific' : 'hydraulic';
      const result = pressureResponse(
        num(values, 't1'), num(values, 'p1'), num(values, 't2'), num(values, 'p2'), basis,
      );
      return {
        headline: fx(result.response, 3),
        unit: 'response (s per unit)',
        tone: result.verdict,
        verdict: verdictLine(
          result.verdict,
          '0.20 or less. The mould sees a step, not a ramp.',
          'Above 0.20. The parts at the end of the flow are packed for less of the hold than the parts at the start.',
        ),
        rows: [
          { label: 'Time difference', value: `${fx(result.timeDiff, 3)} s` },
          { label: 'Pressure difference', value: `${fx(result.pressureDiff, 1)} psi` },
          { label: 'Divisor', value: String(result.divisor) },
        ],
        note: 'Response = (T2 − T1) ÷ ((P2 − P1) ÷ divisor).',
      };
    },
  },
  {
    study: 'platen-deflection',
    intro:
      'Five readings during pack and hold, in the unit you measured. There is no pass figure — the acceptable value is the tool designer’s, so this only reports the average.',
    fields: Array.from({ length: 5 }, (_, i) => ({ id: `d${i + 1}`, label: `Cycle ${i + 1}`, unit: 'mm' })),
    compute: (values) => {
      const readings = Array.from({ length: 5 }, (_, i) => num(values, `d${i + 1}`));
      const result = averageDeflection(readings);
      return {
        headline: fx(result.average, 3),
        unit: 'mm average deflection',
        tone: result.verdict,
        verdict: 'Recorded. The acceptable value is set by the tool designer, so this reading belongs in the tool records rather than in a pass mark.',
        rows: [
          { label: 'Sum of readings', value: `${fx(result.sum, 3)} mm` },
          { label: 'Cycles averaged', value: String(result.cycles) },
        ],
        note: 'Average = sum ÷ cycles, as the sheet’s T28 cell.',
      };
    },
  },
  {
    study: 'mould-deflection',
    intro:
      'Five readings with the injection unit in contact, under full clamp and full nozzle force. As with the platen, the reading is evidence, not a grade.',
    fields: Array.from({ length: 5 }, (_, i) => ({ id: `d${i + 1}`, label: `Cycle ${i + 1}`, unit: 'mm' })),
    compute: (values) => {
      const readings = Array.from({ length: 5 }, (_, i) => num(values, `d${i + 1}`));
      const result = averageDeflection(readings);
      return {
        headline: fx(result.average, 3),
        unit: 'mm average deflection',
        tone: result.verdict,
        verdict: 'Recorded. A mould that flexes under clamp is being packed through a moving wall — the designer sets the limit.',
        rows: [
          { label: 'Sum of readings', value: `${fx(result.sum, 3)} mm` },
          { label: 'Cycles averaged', value: String(result.cycles) },
        ],
      };
    },
  },
  {
    study: 'melt-temperature',
    intro:
      'Enter the measured melt temperature and the supplier’s range for the grade. The sheet passes the reading when it falls between the two.',
    fields: [
      { id: 'measured', label: 'Measured melt', unit: '°C' },
      { id: 'low', label: 'Range low', unit: '°C' },
      { id: 'high', label: 'Range high', unit: '°C' },
    ],
    compute: (values) => {
      const result = meltTemperature(num(values, 'measured'), num(values, 'low'), num(values, 'high'));
      return {
        headline: fx(num(values, 'measured'), 0),
        unit: '°C measured',
        tone: result.verdict,
        verdict: verdictLine(
          result.verdict,
          'Inside the target range. This is the number that goes on the process sheet.',
          result.position === 'below'
            ? 'Below the range. Short shots and high viscosity follow; check residence time and zone settings together.'
            : 'Above the range. Degradation and flashing follow; check shear heating before raising zones again.',
        ),
        rows: [
          { label: 'Range low', value: `${fx(num(values, 'low'), 0)} °C` },
          { label: 'Range high', value: `${fx(num(values, 'high'), 0)} °C` },
          { label: 'Position', value: result.position },
        ],
      };
    },
  },
  {
    study: 'water-flow',
    intro:
      'Velocity, inside diameter and the kinematic viscosity at the measured coolant temperature. The regime follows from the Reynolds number against the workbook’s thresholds.',
    fields: [
      { id: 'coolant', label: 'Coolant', options: [{ value: 'water', label: 'Water (Re > 4 000)' }, { value: 'glycol', label: '50/50 glycol (Re > 5 000)' }] },
      { id: 'velocity', label: 'Flow velocity', unit: 'mm/s' },
      { id: 'diameter', label: 'Inside diameter', unit: 'mm' },
      { id: 'viscosity', label: 'Kinematic viscosity', unit: 'cSt' },
    ],
    compute: (values) => {
      const coolant = values.coolant === 'glycol' ? 'glycol' : 'water';
      const result = waterFlow(
        num(values, 'velocity'), num(values, 'diameter'), num(values, 'viscosity'), coolant,
      );
      return {
        headline: fx(result.reynolds, 0),
        unit: `Re (threshold ${result.threshold})`,
        tone: result.verdict,
        verdict: verdictLine(
          result.verdict,
          `Turbulent. The circuit is removing heat the way it has to.`,
          result.regime === 'transitional'
            ? 'Transitional. Between laminar and turbulent — the cooling is neither predictable nor efficient, and more flow closes it.'
            : 'Laminar. The layer touching the steel is nearly stationary, so heat crosses it by conduction and roughly half the cooling is lost.',
        ),
        rows: [
          { label: 'Regime', value: result.regime, tone: result.verdict },
          { label: 'Threshold for this coolant', value: String(result.threshold) },
        ],
        note: 'Re = velocity × diameter ÷ kinematic viscosity, with mm and cSt.',
      };
    },
  },
  {
    study: 'cavity-imbalance',
    intro:
      'Weigh every cavity separately on a fill-only short shot, at one speed. Under 6.00% the mould is balanced at that speed.',
    fields: weights(6, 'w'),
    compute: (values) => {
      const read = [...Array.from({ length: 6 }, (_, i) => num(values, `w${i + 1}`))];
      const result = cavityImbalance(read);
      return {
        headline: fx(result.variationPct, 2),
        unit: '% variation',
        tone: result.verdict,
        verdict: verdictLine(
          result.verdict,
          'Under 6.00% at this speed. Test faster: imbalance usually closes as fill speed rises, and the fastest acceptable speed is the optimum.',
          'Over 6.00% at this speed. Record it, then repeat faster — and only blame the tool once the machine’s check ring has passed.',
        ),
        rows: [
          { label: 'Heaviest cavity', value: `${fx(result.heaviest, 2)} g` },
          { label: 'Lightest cavity', value: `${fx(result.lightest, 2)} g${result.worstCavity >= 0 ? ` (cavity ${result.worstCavity + 1})` : ''}` },
          { label: 'Average', value: `${fx(result.average, 3)} g` },
        ],
      };
    },
  },
  {
    study: 'clamp-force-study',
    intro:
      'The study’s own arithmetic: one part’s projected area, the cavity count, the runner area, and the material’s tonnage factor. For margin, press fit and a printable sheet, open the full calculator.',
    fields: [
      { id: 'area', label: 'Area of one part', unit: 'cm²' },
      { id: 'cavities', label: 'Cavities', unit: 'pcs' },
      { id: 'runner', label: 'Runner area', unit: 'cm²' },
      { id: 'factor', label: 'Tonnage factor', unit: 't/cm²' },
    ],
    compute: (values) => {
      const result = clampForceStudy(
        num(values, 'area'), num(values, 'cavities'), num(values, 'runner'), num(values, 'factor'),
      );
      return {
        headline: fx(result.requiredTon, 2),
        unit: 'metric tonne required',
        tone: result.verdict,
        verdict: 'Calculated. This sizes the press to book; the clamp the process actually needs is found on that press with a reduction study.',
        rows: [
          { label: 'Total projected area', value: `${fx(result.totalAreaCm2, 2)} cm²` },
          { label: 'Part area × cavities', value: `${fx(num(values, 'area') * num(values, 'cavities'), 2)} cm²` },
          { label: 'Runner area', value: `${fx(num(values, 'runner'), 2)} cm²` },
        ],
        note: 'Required = (part area × cavities + runner area) × tonnage factor.',
      };
    },
  },
  {
    study: 'fill-flow-study',
    intro:
      'A flow rate in volumetric terms is the only form that travels between machines. Enter the linear speed, the screw diameter and the machine’s pressure limits.',
    fields: [
      { id: 'speed', label: 'Linear fill speed', unit: 'mm/s' },
      { id: 'diameter', label: 'Screw diameter', unit: 'mm' },
      { id: 'hydraulic', label: 'Max hydraulic pressure', unit: 'bar' },
      { id: 'ratio', label: 'Intensification ratio', unit: '×' },
    ],
    compute: (values) => {
      const area = screwAreaMm2(num(values, 'diameter'));
      const flow = volumetricFlowMm3PerS(num(values, 'speed'), num(values, 'diameter'));
      const specific = specificPressure(num(values, 'hydraulic'), num(values, 'ratio'));
      const ok = flow > 0;
      return {
        headline: fx(flow / 1000, 2),
        unit: 'cm³/s volumetric flow',
        tone: ok ? 'pass' : 'incomplete',
        verdict: ok
          ? 'Calculated. Quote this figure per machine in the target-machine table: a percentage of maximum speed does not travel.'
          : 'Fill in the speed and screw diameter to calculate.',
        rows: [
          { label: 'Screw area', value: `${fx(area, 1)} mm²` },
          { label: 'Maximum specific pressure', value: `${fx(specific, 0)} bar` },
        ],
        note: 'Flow = linear speed × screw area; screw area = d² × 0.7854; specific pressure = ratio × hydraulic.',
      };
    },
  },
  {
    study: 'pressure-drop',
    intro:
      'Four peak V→P pressures in flow order. The loss at each stage is the difference from the previous one, which is what attributes the restriction.',
    fields: [
      { id: 'air', label: 'Air shot', unit: 'bar' },
      { id: 'sprue', label: 'Sprue and runners', unit: 'bar' },
      { id: 'gate', label: 'Just inside gate', unit: 'bar' },
      { id: 'fill', label: 'Fill-only short shot', unit: 'bar' },
    ],
    compute: (values) => {
      const result = pressureLoss(
        num(values, 'air'), num(values, 'sprue'), num(values, 'gate'), num(values, 'fill'),
      );
      const ok = Number.isFinite(result.total);
      return {
        headline: fx(result.total, 0),
        unit: 'bar total loss',
        tone: ok ? 'pass' : 'incomplete',
        verdict: ok
          ? `Largest loss is across the ${result.worstStage.toLowerCase()}. That is the steel to look at first.`
          : 'Fill in all four pressures to attribute the loss.',
        rows: [
          { label: 'Runner loss', value: `${fx(result.runnerLoss, 0)} bar`, tone: result.worstStage === 'Sprue and runners' ? 'fail' : 'muted' },
          { label: 'Gate loss', value: `${fx(result.gateLoss, 0)} bar`, tone: result.worstStage === 'Gate' ? 'fail' : 'muted' },
          { label: 'Cavity loss', value: `${fx(result.cavityLoss, 0)} bar`, tone: result.worstStage === 'Cavity' ? 'fail' : 'muted' },
        ],
        note: 'Each loss is the difference between consecutive stages, not against the air shot.',
      };
    },
  },
  {
    study: 'hold-time-study',
    intro:
      'Part weight against second-stage time. The sheet reports the seal as falling between two shots, and the suggested hold time as one second past the top of that interval.',
    fields: Array.from({ length: 6 }, (_, i) => [
      { id: `t${i + 1}`, label: `Hold ${i + 1}`, unit: 's' },
      { id: `p${i + 1}`, label: `Weight ${i + 1}`, unit: 'g' },
    ]).flat(),
    compute: (values) => {
      const steps = Array.from({ length: 6 }, (_, i) => ({
        seconds: num(values, `t${i + 1}`),
        weight: num(values, `p${i + 1}`),
      }));
      const result = gateSeal(steps);
      return {
        headline: result.sealedBetween ? `${result.sealedBetween[0]}–${result.sealedBetween[1]}` : '—',
        unit: 's gate seal interval',
        tone: result.verdict,
        verdict: verdictLine(
          result.verdict,
          `Sealed between those two shots. Suggested hold time: ${fx(result.suggestedHoldS, 0)} s — one second past the top of the interval.`,
          'Weight still climbing at the last reading. Increase second-stage time further; the gate has not sealed.',
        ),
        rows: result.rows.map((row) => ({
          label: `${row.seconds} s`,
          value: `${fx(row.weight, 3)} g${Number.isFinite(row.changePct) ? ` (${row.changePct >= 0 ? '+' : ''}${fx(row.changePct, 2)}%)` : ''}`,
        })),
        note: 'Seal = the first interval whose weight change stays under 1% for every shot after it.',
      };
    },
  },
  {
    study: 'in-mould-rheology',
    intro:
      'The study produces a curve, not a number. Record the sweep here and read where injection time stops falling while peak pressure keeps climbing.',
    fields: Array.from({ length: 4 }, (_, i) => [
      { id: `s${i + 1}`, label: `Set speed ${i + 1}`, unit: 'mm/s' },
      { id: `t${i + 1}`, label: `Fill time ${i + 1}`, unit: 's' },
      { id: `p${i + 1}`, label: `Peak pressure ${i + 1}`, unit: 'bar' },
    ]).flat(),
    compute: (values) => {
      const rows = Array.from({ length: 4 }, (_, i) => ({
        speed: num(values, `s${i + 1}`),
        time: num(values, `t${i + 1}`),
        pressure: num(values, `p${i + 1}`),
      })).filter((r) => Number.isFinite(r.speed) && r.speed > 0 && Number.isFinite(r.time) && r.time > 0);

      if (rows.length < 3) {
        return { headline: '—', unit: 's at the flat point', tone: 'incomplete', verdict: 'Fill in at least three speeds to see a curve.', rows: [] };
      }

      /*
       * The flat point is where a further increase in speed buys less than 5%
       * more fill time. That is the workbook's "injection time does not decrease
       * but peak pressure continues to increase" rule, expressed as a number.
       */
      let flatIndex = rows.length - 1;
      for (let i = 1; i < rows.length; i += 1) {
        const gain = (rows[i - 1]!.time - rows[i]!.time) / rows[i - 1]!.time;
        const pressureUp = rows[i]!.pressure > rows[i - 1]!.pressure;
        if (gain < 0.05 && pressureUp) { flatIndex = i - 1; break; }
      }
      const flat = rows[flatIndex]!;
      return {
        headline: fx(flat.time, 2),
        unit: 's at the flat point',
        tone: 'pass',
        verdict: `Another 5% of time is not being bought past ${fx(flat.speed, 0)} mm/s while pressure keeps climbing. That speed is the process sheet figure.`,
        rows: rows.map((r) => ({ label: `${fx(r.speed, 0)} mm/s`, value: `${fx(r.time, 2)} s · ${fx(r.pressure, 0)} bar` })),
        note: 'Flat point = the first speed where the next step gains under 5% of fill time while pressure still rises.',
      };
    },
  },
  {
    study: 'cooling-optimisation',
    intro:
      'The hottest, least cooled section at ejection, against the target band for that material and tolerance. Read the unit warning on the cooling reference table first.',
    fields: [
      { id: 'hottest', label: 'Hottest section at ejection', unit: '°' },
      { id: 'low', label: 'Band low', unit: '°' },
      { id: 'high', label: 'Band high', unit: '°' },
    ],
    compute: (values) => {
      const result = coolingCheck(num(values, 'hottest'), num(values, 'low'), num(values, 'high'));
      return {
        headline: fx(num(values, 'hottest'), 0),
        unit: 'at ejection',
        tone: result.verdict,
        verdict: verdictLine(
          result.verdict,
          'Inside the band. Record the optimised cooling time and confirm the part still makes dimension.',
          result.margin < 0
            ? 'Below the band — the part is being ejected colder than it needs to be, which is cycle time given away.'
            : 'Above the band — the hottest section is still soft. Add cooling time or fix the circuit before shortening the cycle.',
        ),
        rows: [
          { label: 'Band', value: `${fx(num(values, 'low'), 0)} – ${fx(num(values, 'high'), 0)}` },
          { label: 'Distance from band', value: Number.isFinite(result.margin) ? `${fx(result.margin, 1)}` : '—' },
        ],
      };
    },
  },
];

/** The simulator for a study, if it has one. */
export function simulatorFor(study: string): SimSpec | null {
  return SIMULATORS.find((entry) => entry.study === study) ?? null;
}

/**
 * The study's verdict list, for the SOP progress line.
 *
 * Kept here rather than in the component so the tally and the simulator agree
 * about what "done" means: every step filled and passing.
 */
export function studyTally(verdicts: readonly Verdict[]) {
  return stepTally(verdicts);
}

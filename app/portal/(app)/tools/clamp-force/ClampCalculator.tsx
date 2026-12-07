'use client';

/**
 * Clamp force calculator — a compact calculator body and a separate result sheet.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THE INPUTS ARE A BOX AND NOT A FORM
 *
 *  The first version spread the inputs over a full column: two fields per row,
 *  a card per part, an accordion for the overrides. It read like a settings page,
 *  and a settings page invites browsing. A calculator invites a calculation.
 *
 *  So the inputs are one narrow body with a display at the top — label on the
 *  left, field on the right, one row per quantity, the way a physical calculator
 *  is laid out. Everything you touch is inside a single border, and the answer
 *  is at the top of that border rather than in a column beside it.
 *
 *  ── Why the result is a separate sheet ──────────────────────────────────
 *  The number is for you. The sheet is for the mould trial: it carries the
 *  inputs that produced the number, both methods, the press, the date and a
 *  signature line, so it can be printed, signed and filed. Mixing the two means
 *  the printed page has to filter the screen, which is where print layouts go
 *  wrong.
 *
 *  The print rules live in `portal.css` under `@media print` and hide
 *  everything except `.clamp-sheet`.
 * ════════════════════════════════════════════════════════════════════════
 */

import { useCallback, useMemo, useState } from 'react';

import {
  calculateClampForce,
  defaultInput,
  difficultyClass,
  emptyPart,
  forceCurve,
  loadMachines,
  methodMessage,
  methodVerdict,
  type ClampInput,
  type PartInput,
} from '@/lib/portal/clamp';
import {
  areaStackHeight,
  compareHeight,
  curveHeight,
  drawAreaStack,
  drawForceCurve,
  drawMachineLadder,
  drawMethodComparison,
  ladderHeight,
} from '@/lib/portal/clamp-chart';
import { useCanvas } from '@/lib/portal/use-canvas';
import BrandMark from '@/components/shared/BrandMark';

import DifficultyPicker from './DifficultyPicker';
import PhotoAttachments, { type SheetPhoto } from './PhotoAttachments';

const MACHINES = loadMachines();

interface Preset {
  readonly label: string;
  readonly input: ClampInput;
}

const PRESETS: readonly Preset[] = [
  {
    label: 'Enclosure',
    input: {
      ...defaultInput(),
      parts: [{ name: 'Cover', lengthMm: 180, widthMm: 120, holeAreaCm2: 0, areaOverrideCm2: null, cavities: 2 }],
      runnerPerCavityCm2: 18,
      sprueAreaCm2: 6,
      difficulty: 'Medium',
    },
  },
  {
    label: 'Thin-wall lid',
    input: {
      ...defaultInput(),
      parts: [{ name: 'Lid', lengthMm: 120, widthMm: 90, holeAreaCm2: 0, areaOverrideCm2: null, cavities: 4 }],
      runnerPerCavityCm2: 1.5,
      sprueAreaCm2: 4,
      difficulty: 'Difficult',
    },
  },
  {
    label: 'Lens',
    input: {
      ...defaultInput(),
      parts: [{ name: 'Lens', lengthMm: 90, widthMm: 70, holeAreaCm2: 4, areaOverrideCm2: null, cavities: 2 }],
      runnerPerCavityCm2: 1,
      sprueAreaCm2: 2.5,
      difficulty: 'Very difficult',
    },
  },
  {
    label: 'Family',
    input: {
      ...defaultInput(),
      parts: [
        { name: 'Cover A', lengthMm: 180, widthMm: 120, holeAreaCm2: 0, areaOverrideCm2: null, cavities: 2 },
        { name: 'Bracket B', lengthMm: 90, widthMm: 60, holeAreaCm2: 0, areaOverrideCm2: null, cavities: 1 },
        { name: 'Latch C', lengthMm: 50, widthMm: 25, holeAreaCm2: 0, areaOverrideCm2: null, cavities: 4 },
      ],
      runnerPerCavityCm2: 24 / 7,
      sprueAreaCm2: 6,
      difficulty: 'Medium',
    },
  },
];

/** One row of the calculator body: label, field, unit. */
function Row({
  id,
  label,
  value,
  onChange,
  unit,
  min = 0,
  step = 1,
  placeholder,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  unit?: string;
  min?: number;
  step?: number;
  placeholder?: string;
}) {
  return (
    <div className="key-row">
      <label htmlFor={id}>{label}</label>
      <span className="key-field">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          step={step}
          placeholder={placeholder}
          value={value === null || !Number.isFinite(value) ? '' : value}
          onChange={(event) => {
            const raw = event.target.value;
            onChange(raw === '' ? null : Number(raw));
          }}
        />
        {unit && <span className="key-unit">{unit}</span>}
      </span>
    </div>
  );
}

export default function ClampCalculator() {
  const [input, setInput] = useState<ClampInput>(PRESETS[0]!.input);
  const [activePreset, setActivePreset] = useState(0);
  const [openPart, setOpenPart] = useState(0);
  const [job, setJob] = useState({ part: '', engineer: '', machine: '' });
  /*
   * Photos live only in this component's state.
   *
   * They are resized to a data URL by `PhotoAttachments` and never leave the
   * page: a mould photo is the customer's property, and a report sheet is a
   * document rather than a submission, so there is nothing to store.
   */
  const [photos, setPhotos] = useState<readonly SheetPhoto[]>([]);
  /*
   * The x axis of the force curve, in cm². `null` means "follow the part":
   * 2.2× the current projected area, which is the window that shows the next
   * press size without the interesting part being squashed into the left fifth
   * of the chart. Once the engineer types a value it is theirs and stops
   * following, because a range that jumps while you are reading it is worse
   * than a range that is wrong.
   */
  const [rangeOverride, setRangeOverride] = useState<number | null>(null);

  const result = useMemo(() => calculateClampForce(input, MACHINES), [input]);
  const verdict = methodVerdict(result);
  const metric = result.requirementMetricTonf;
  const chosen = result.fit.machine;

  const patch = (next: Partial<ClampInput>) => setInput((current) => ({ ...current, ...next }));
  const patchPart = (index: number, next: Partial<PartInput>) =>
    setInput((current) => ({
      ...current,
      parts: current.parts.map((part, i) => (i === index ? { ...part, ...next } : part)),
    }));

  const capacities = MACHINES.filter((machine) => machine.active).map((machine) => machine.shortTon);

  /* ---- charts ------------------------------------------------------- */
  /* The slices are derived once so the stack chart can measure its own legend. */
  const slices = useMemo(
    () => [
      { label: 'Parts', value: result.partsAreaCm2, colour: '#c24d10' },
      { label: 'Runners', value: result.runnerAreaCm2, colour: '#e8631c' },
      { label: 'Sprue', value: Math.max(0, input.sprueAreaCm2), colour: '#ffc93c' },
      { label: 'Other', value: Math.max(0, input.otherAreaCm2), colour: '#8a8377' },
    ],
    [result.partsAreaCm2, result.runnerAreaCm2, input.sprueAreaCm2, input.otherAreaCm2],
  );

  /* The window the curve is drawn over. Always at least big enough to hold
     the part itself, so a typed range smaller than the part does not hide it. */
  const curveRange = Math.max(
    rangeOverride ?? Math.max(result.totalAreaCm2 * 2.2, 100),
    result.totalAreaCm2 * 1.05,
    1,
  );

  const ladder = useCanvas(
    (ctx, width, height) =>
      drawMachineLadder(ctx, {
        capacities,
        requirement: result.requirementShortTon,
        chosen: chosen?.shortTon ?? null,
        width,
        height,
      }),
    ladderHeight(),
  );

  const compare = useCanvas(
    (ctx, width, height) =>
      drawMethodComparison(ctx, {
        factor: result.withMarginFactorShortTon,
        pressure: result.withMarginPressureShortTon,
        width,
        height,
      }),
    compareHeight(),
  );

  /*
   * The stack measures its own legend. A 1×1 scratch context is enough to
   * measure text: `measureText` does not care about the canvas size, and this
   * keeps the height honest before the real canvas exists.
   */
  const stack = useCanvas((ctx, width, height) =>
    drawAreaStack(ctx, { slices, width, height }), (width) => {
    const scratch = document.createElement('canvas').getContext('2d');
    if (!scratch) return 60;
    return areaStackHeight(scratch, slices, width);
  });

  const curve = useCanvas(
    (ctx, width, height) =>
      drawForceCurve(ctx, {
        points: forceCurve(result, curveRange),
        marker: { areaCm2: result.totalAreaCm2, shortTon: result.requirementShortTon },
        capacities,
        rangeCm2: curveRange,
        width,
        height,
      }),
    curveHeight(),
  );

  const print = useCallback(() => window.print(), []);

  return (
    <>
      {/* ================================================= calculator body */}
      <div className="clamp-layout">
        <section className="clamp-body" aria-label="Clamp force calculator">
          <div className="clamp-display">
            <div className="clamp-display-top">
              <span>Clamp requirement</span>
              <span className="clamp-display-unit">short ton</span>
            </div>
            <div className="clamp-display-value">
              {result.incomplete ? '—' : Math.ceil(result.requirementShortTon)}
            </div>
            <div className="clamp-display-sub">
              {result.incomplete
                ? 'Enter part dimensions'
                : `${metric.toFixed(1)} metric tonf · ${Math.round(input.safetyMargin * 100)}% margin`}
            </div>
            <div className="clamp-display-press">
              {chosen ? (
                <>
                  <strong>{chosen.shortTon} ton</strong> press · {Math.round(result.fit.utilisation * 100)}% used
                </>
              ) : (
                'No press large enough'
              )}
            </div>
          </div>

          <div className="clamp-keys">
            <div className="key-presets">
              {PRESETS.map((preset, index) => (
                <button
                  key={preset.label}
                  type="button"
                  data-active={activePreset === index}
                  onClick={() => {
                    setInput(preset.input);
                    setActivePreset(index);
                    setOpenPart(0);
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* ---- parts ---------------------------------------------- */}
            {input.parts.map((part, index) => {
              const open = openPart === index;
              return (
                <div key={index} className="key-group" data-open={open}>
                  <div className="key-group-head">
                    <button
                      type="button"
                      className="key-group-toggle"
                      aria-expanded={open}
                      onClick={() => setOpenPart(open ? -1 : index)}
                    >
                      <span className="key-group-index">{index + 1}</span>
                      <span className="key-group-name">{part.name || `Part ${index + 1}`}</span>
                      <span className="key-group-meta">{part.cavities} cav</span>
                    </button>
                    {input.parts.length > 1 && (
                      <button
                        type="button"
                        className="key-group-remove"
                        aria-label={`Remove ${part.name || `part ${index + 1}`}`}
                        onClick={() =>
                          setInput((current) => ({
                            ...current,
                            parts: current.parts.filter((_, i) => i !== index),
                            }))
                        }
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {open && (
                    <div className="key-group-body">
                      <div className="key-row">
                        <label htmlFor={`name-${index}`}>Name</label>
                        <span className="key-field">
                          <input
                            id={`name-${index}`}
                            type="text"
                            value={part.name}
                            placeholder={`Part ${index + 1}`}
                            onChange={(event) => patchPart(index, { name: event.target.value })}
                          />
                        </span>
                      </div>
                      <Row
                        id={`len-${index}`}
                        label="Length"
                        unit="mm"
                        value={part.lengthMm || null}
                        onChange={(value) => patchPart(index, { lengthMm: value ?? 0 })}
                      />
                      <Row
                        id={`wid-${index}`}
                        label="Width"
                        unit="mm"
                        value={part.widthMm || null}
                        onChange={(value) => patchPart(index, { widthMm: value ?? 0 })}
                      />
                      <Row
                        id={`holes-${index}`}
                        label="Holes"
                        unit="cm²"
                        value={part.holeAreaCm2 || null}
                        onChange={(value) => patchPart(index, { holeAreaCm2: value ?? 0 })}
                      />
                      <Row
                        id={`cav-${index}`}
                        label="Cavities"
                        min={1}
                        value={part.cavities}
                        onChange={(value) => patchPart(index, { cavities: Math.max(1, Math.round(value ?? 1)) })}
                      />
                      <Row
                        id={`area-${index}`}
                        label="Area override"
                        unit="cm²"
                        value={part.areaOverrideCm2}
                        placeholder="auto"
                        onChange={(value) => patchPart(index, { areaOverrideCm2: value })}
                      />
                    </div>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              className="key-add"
              onClick={() => {
                setInput((current) => ({
                  ...current,
                  parts: [...current.parts, { ...emptyPart(), name: `Part ${current.parts.length + 1}` }],
                }));
                setOpenPart(input.parts.length);
              }}
            >
              + part
            </button>

            {/* ---- feed ------------------------------------------------ */}
            <div className="key-divider">Feed system</div>
            <Row
              id="runner"
              label="Runner / cavity"
              unit="cm²"
              value={input.runnerPerCavityCm2 || null}
              onChange={(value) => patch({ runnerPerCavityCm2: value ?? 0 })}
            />
            <Row
              id="sprue"
              label="Sprue"
              unit="cm²"
              value={input.sprueAreaCm2 || null}
              onChange={(value) => patch({ sprueAreaCm2: value ?? 0 })}
            />
            <Row
              id="other"
              label="Other area"
              unit="cm²"
              value={input.otherAreaCm2 || null}
              onChange={(value) => patch({ otherAreaCm2: value ?? 0 })}
            />

            {/* ---- difficulty ------------------------------------------ */}
            <div className="key-divider">Difficulty</div>
            {/*
              * Our own list, not a `<select>`.
              *
              * A native select popup is drawn by the operating system: grey and
              * full-screen on Android, a blue-ripple sheet, a translucent menu on
              * macOS. In the middle of a branded sheet it reads as somebody
              * else's form. It also cannot show why each class exists — the two
              * columns below (factor and the kind of part) are the whole reason
              * to choose one.
              */}
            <DifficultyPicker
              value={input.difficulty}
              onChange={(next) => patch({ difficulty: next })}
            />

            {/* ---- assumptions ---------------------------------------- */}
            <div className="key-divider">Assumptions</div>
            <Row
              id="margin"
              label="Safety margin"
              unit="%"
              value={Math.round(input.safetyMargin * 100)}
              onChange={(value) => patch({ safetyMargin: Math.max(0, value ?? 0) / 100 })}
            />
            {/*
              * Both of these are editable *ranges*, not overrides dressed up as
              * inputs. The class supplies the default (4.5 ton/in² for Medium),
              * and typing here replaces it for this sheet only — a plant whose
              * validated factor is 5.2 should not have to argue with a fixed
              * band, and the sheet must show what was actually used.
              */}
            <Row
              id="factor-override"
              label="Factor"
              unit="ton/in²"
              step={0.1}
              value={input.factorOverride}
              placeholder={`${difficultyClass(input.difficulty).factor} auto`}
              onChange={(value) => patch({ factorOverride: value })}
            />
            <Row
              id="pressure-override"
              label="Cavity pressure"
              unit="bar"
              value={input.pressureOverride}
              placeholder={`${Math.round(difficultyClass(input.difficulty).pressureBar)} auto`}
              onChange={(value) => patch({ pressureOverride: value })}
            />

            <p className="key-hint">
              Leave blank to use the class. Type a number to use yours — the sheet
              prints whichever it used.
            </p>

            <button
              type="button"
              className="key-reset"
              onClick={() => {
                setInput(PRESETS[0]!.input);
                setActivePreset(0);
                setOpenPart(0);
              }}
            >
              Reset
            </button>
          </div>
        </section>

        {/* =============================================== result sheet */}
        <section className="clamp-sheet" aria-label="Result sheet">
          <header className="sheet-head">
            <div>
              <p className="sheet-kicker">Clamp force calculation</p>
              <h2 className="sheet-title">
                {input.parts.map((part) => part.name).filter(Boolean).join(' + ') || 'Untitled part'}
              </h2>
            </div>
            <div className="sheet-brand">
              <BrandMark size={26} />
              <div>
                <strong>Scientific Molding</strong>
                <span>Training Series</span>
              </div>
            </div>
          </header>

          <div className="sheet-meta">
            <label>
              <span>Job / part no.</span>
              <input
                value={job.part}
                placeholder="—"
                onChange={(event) => setJob({ ...job, part: event.target.value })}
              />
            </label>
            <label>
              <span>Engineer</span>
              <input
                value={job.engineer}
                placeholder="—"
                onChange={(event) => setJob({ ...job, engineer: event.target.value })}
              />
            </label>
            <label>
              <span>Date</span>
              <input
                value={job.machine}
                placeholder={new Date().toISOString().slice(0, 10)}
                onChange={(event) => setJob({ ...job, machine: event.target.value })}
              />
            </label>
          </div>

          <div className="sheet-hero">
            <div>
              <span className="sheet-hero-label">Clamp requirement</span>
              <div className="sheet-hero-value">
                {result.incomplete ? '—' : Math.ceil(result.requirementShortTon)}
                <span>short ton</span>
              </div>
              <span className="sheet-hero-alt">
                {result.incomplete ? '' : `${metric.toFixed(1)} metric tonf`}
              </span>
            </div>
            <div className="sheet-press">
              <span className="sheet-hero-label">Suggested press</span>
              <div className="sheet-press-value">
                {chosen ? `${chosen.shortTon} ton` : '—'}
              </div>
              <span className="sheet-hero-alt">
                {chosen
                  ? `${chosen.id} · tie bars ${chosen.tieBarWidthMm} × ${chosen.tieBarHeightMm} mm`
                  : 'No active press is large enough'}
              </span>
            </div>
          </div>

          <div className="sheet-verdict" data-tone={verdict}>
            {methodMessage(result)}
          </div>

          <div className="sheet-section">
            <h3>Inputs</h3>
            <table className="sheet-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Basis</th>
                  <th scope="col" className="num">Area</th>
                </tr>
              </thead>
              <tbody>
                {input.parts.map((part, index) => (
                  <tr key={index}>
                    <th>{part.name || `Part ${index + 1}`}</th>
                    <td>
                      {part.lengthMm || 0} × {part.widthMm || 0} mm · {part.cavities} cav
                      {part.holeAreaCm2 ? ` · ${part.holeAreaCm2} cm² holes` : ''}
                    </td>
                    <td className="num">
                      {(part.areaOverrideCm2 ?? result.parts[index]?.areaPerCavityCm2 ?? 0).toFixed(1)} cm²
                    </td>
                  </tr>
                ))}
                <tr>
                  <th>Runner / cavity</th>
                  <td>{input.runnerPerCavityCm2} cm² × {result.parts.reduce((sum, p) => sum + p.cavities, 0)} cavities</td>
                  <td className="num">{result.runnerAreaCm2.toFixed(1)} cm²</td>
                </tr>
                <tr>
                  <th>Sprue</th>
                  <td>whole mould</td>
                  <td className="num">{input.sprueAreaCm2.toFixed(1)} cm²</td>
                </tr>
                {input.otherAreaCm2 > 0 && (
                  <tr>
                    <th>Other</th>
                    <td>whole mould</td>
                    <td className="num">{input.otherAreaCm2.toFixed(1)} cm²</td>
                  </tr>
                )}
                <tr className="sheet-total">
                  <th>Total projected area</th>
                  <td>{result.totalAreaIn2.toFixed(2)} in²</td>
                  <td className="num">{result.totalAreaCm2.toFixed(1)} cm²</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="sheet-section">
            <h3>Calculation</h3>
            <table className="sheet-table">
              <thead>
                <tr>
                  <th scope="col">Step</th>
                  <th scope="col">Basis</th>
                  <th scope="col" className="num">Value</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>Difficulty class</th>
                  <td>{result.difficulty.label} · {result.difficulty.typicalUse}</td>
                  <td className="num">{result.factorUsed.toFixed(2)} ton/in²</td>
                </tr>
                <tr>
                  <th>Effective cavity pressure</th>
                  <td>{input.pressureOverride ? 'measured override' : 'derived from factor'}</td>
                  <td className="num">{Math.round(result.pressureUsedBar)} bar</td>
                </tr>
                <tr>
                  <th>By factor method</th>
                  <td>{result.totalAreaIn2.toFixed(2)} in² × {result.factorUsed.toFixed(2)}</td>
                  <td className="num">{result.forceByFactorShortTon.toFixed(1)} ton</td>
                </tr>
                <tr>
                  <th>By pressure method</th>
                  <td>area × {Math.round(result.pressureUsedBar)} bar</td>
                  <td className="num">{result.forceByPressureShortTon.toFixed(1)} ton</td>
                </tr>
                <tr>
                  <th>Safety margin</th>
                  <td>{Math.round(input.safetyMargin * 100)}%</td>
                  <td className="num">×{1 + input.safetyMargin}</td>
                </tr>
                <tr className="sheet-total">
                  <th>Required clamp</th>
                  <td>{metric.toFixed(1)} metric tonf</td>
                  <td className="num">{result.requirementShortTon.toFixed(1)} ton</td>
                </tr>
              </tbody>
            </table>
          </div>

          <PhotoAttachments photos={photos} onChange={setPhotos} />

            <div className="sheet-section sheet-charts">
            <div className="sheet-chart">
              <h4>Press selection</h4>
              <canvas ref={ladder} role="img" aria-label={`Requirement ${Math.ceil(result.requirementShortTon)} short ton; press ${chosen?.shortTon ?? 'none'}.`} />
            </div>
            <div className="sheet-chart">
              <h4>Two methods</h4>
              <canvas ref={compare} role="img" aria-label={`Factor ${result.withMarginFactorShortTon.toFixed(1)} ton; pressure ${result.withMarginPressureShortTon.toFixed(1)} ton.`} />
            </div>
            <div className="sheet-chart">
              <h4>Area split</h4>
              <canvas ref={stack} role="img" aria-label={`Parts ${result.partsAreaCm2.toFixed(1)} cm²; runners ${result.runnerAreaCm2.toFixed(1)} cm².`} />
            </div>
            <div className="sheet-chart sheet-chart-wide">
              <div className="sheet-chart-head">
                <h4>Requirement against projected area</h4>
                {/**
                  * The x range is a field because the question "where does the
                  * next press start" only has an answer if you can look further
                  * than twice this part. Typing a number pins it; emptying the
                  * field returns it to following the part, which is the useful
                  * default and never hides the current marker.
                  */}
                <label className="sheet-range no-print">
                  <span>range</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={50}
                    value={rangeOverride === null ? '' : Math.round(rangeOverride)}
                    placeholder={`${Math.round(Math.max(result.totalAreaCm2 * 2.2, 100))}`}
                    aria-label="Chart range in square centimetres"
                    onChange={(event) => {
                      const raw = event.target.value;
                      setRangeOverride(raw === '' ? null : Math.max(1, Number(raw)));
                    }}
                  />
                  <span>cm²</span>
                </label>
              </div>
              <canvas ref={curve} role="img" aria-label="Clamp requirement rising with projected area." />
            </div>
          </div>

          <div className="sheet-sign">
            <div>
              <span>Calculated by</span>
              <strong>{job.engineer || '________________'}</strong>
            </div>
            <div>
              <span>Confirmed on press</span>
              <strong>________________</strong>
            </div>
            <div>
              <span>Date</span>
              <strong>{job.machine || new Date().toISOString().slice(0, 10)}</strong>
            </div>
          </div>

          <p className="sheet-note">
            Estimate only. Confirm with a clamp reduction study on the press before the
            mould is signed off. Model ported from
            <em> clamp-force-calculator-v2026.xlsx</em>; the pressure constant and the
            unit conversion were corrected — see the notes below the calculator.
          </p>

          <p className="sheet-credit">
            Model and training material: <strong>Ts. Mohd Hafiedzzul Bin Malek Riduan</strong>
            {' · '}Scientific Molding Training Series
          </p>

          {/*
            * The closing block. It prints as the last line of the document, so
            * the sheet says what it is and who issued it even when only page
            * two survives a photocopier — which is why the credit is repeated
            * here rather than only at the top.
            */}
          <footer className="sheet-foot">
            <span className="sheet-foot-mark">
              <BrandMark size={16} />
              Scientific Molding Training Series
            </span>
            <span className="sheet-foot-meta">
              Clamp force calculation · {job.part || 'no job number'} ·{' '}
              {job.machine || new Date().toISOString().slice(0, 10)}
            </span>
            <span className="sheet-foot-line" aria-hidden="true" />
          </footer>
        </section>
      </div>

      <div className="clamp-actions">
        <button type="button" className="portal-button" onClick={print}>
          Print / save as PDF
        </button>
        <span className="portal-small portal-muted">
          The sheet is what prints — the calculator stays on screen.
        </span>
      </div>
    </>
  );
}

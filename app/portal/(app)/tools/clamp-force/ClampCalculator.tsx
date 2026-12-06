'use client';

/**
 * Clamp force calculator — the interactive surface.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHAT THIS SCREEN IS TRYING TO DO
 *
 *  The workbook asks a shop-floor engineer to fill eleven blue cells across
 *  three sheets and read six numbers off a fourth. Every one of those steps is
 *  a place to make a mistake, and none of them shows *why* the answer is what
 *  it is.
 *
 *  This screen keeps the workbook's model exactly — same factors, same
 *  constants, same chain — and changes only the presentation:
 *
 *    - every number updates as you type, so the consequence of an input is
 *      visible while you are still thinking about it;
 *    - both methods are drawn on one axis, so agreement or disagreement is
 *      something you see rather than something you compute;
 *    - the press is shown as a ladder of real capacities, because "which
 *      machine do I book" is the actual question;
 *    - the force curve shows what the NEXT part will need, which a single
 *      number cannot.
 *
 *  ── Why the state is one object ─────────────────────────────────────────
 *  `ClampInput` is the calculator's whole world, and the engine is a pure
 *  function of it. Keeping it in one `useState` means the preview, the charts
 *  and the numbers cannot be looking at different values — the failure mode of
 *  splitting inputs across a dozen hooks.
 * ════════════════════════════════════════════════════════════════════════
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  calculateClampForce,
  defaultInput,
  difficultyClass,
  DIFFICULTY_CLASSES,
  emptyPart,
  forceCurve,
  loadMachines,
  methodMessage,
  methodVerdict,
  type ClampInput,
  type PartInput,
} from '@/lib/portal/clamp';
import {
  drawAreaStack,
  drawForceCurve,
  drawMachineLadder,
  drawMethodComparison,
  setupCanvas,
} from '@/lib/portal/clamp-chart';

/** A worked case the operator can load to see the tool behave. */
interface Preset {
  readonly label: string;
  readonly hint: string;
  readonly input: ClampInput;
}

const MACHINES = loadMachines();

const PRESETS: readonly Preset[] = [
  {
    label: 'ABS enclosure cover',
    hint: '2 cavities, medium difficulty',
    input: {
      ...defaultInput(),
      parts: [{ name: 'Cover', lengthMm: 180, widthMm: 120, holeAreaCm2: 0, areaOverrideCm2: null, cavities: 2 }],
      runnerPerCavityCm2: 18,
      sprueAreaCm2: 6,
      difficulty: 'Medium',
    },
  },
  {
    label: 'PP thin-wall lid',
    hint: '4 cavities, difficult',
    input: {
      ...defaultInput(),
      parts: [{ name: 'Lid', lengthMm: 120, widthMm: 90, holeAreaCm2: 0, areaOverrideCm2: null, cavities: 4 }],
      runnerPerCavityCm2: 1.5,
      sprueAreaCm2: 4,
      difficulty: 'Difficult',
    },
  },
  {
    label: 'PC lens, tight pack',
    hint: '2 cavities, very difficult',
    input: {
      ...defaultInput(),
      parts: [{ name: 'Lens', lengthMm: 90, widthMm: 70, holeAreaCm2: 4, areaOverrideCm2: null, cavities: 2 }],
      runnerPerCavityCm2: 1,
      sprueAreaCm2: 2.5,
      difficulty: 'Very difficult',
    },
  },
  {
    label: 'Family mould, 3 parts',
    hint: 'Unequal cavities, from the Family Mold sheet',
    input: {
      ...defaultInput(),
      parts: [
        { name: 'Cover A', lengthMm: 180, widthMm: 120, holeAreaCm2: 0, areaOverrideCm2: null, cavities: 2 },
        { name: 'Bracket B', lengthMm: 90, widthMm: 60, holeAreaCm2: 0, areaOverrideCm2: null, cavities: 1 },
        { name: 'Latch C', lengthMm: 50, widthMm: 25, holeAreaCm2: 0, areaOverrideCm2: null, cavities: 4 },
      ],
      /* The workbook gives the family mould ONE common runner area of 24 cm²
         for all 7 cavities; this model takes it per cavity, so 24 / 7. */
      runnerPerCavityCm2: 24 / 7,
      sprueAreaCm2: 6,
      difficulty: 'Medium',
    },
  },
];

/** A number input that treats empty as "not set" rather than zero. */
function NumField({
  id,
  label,
  value,
  onChange,
  min = 0,
  step = 1,
  suffix,
  hint,
  width,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  step?: number;
  suffix?: string;
  hint?: string;
  width?: number;
}) {
  return (
    <div className="portal-field" style={width ? { maxWidth: width } : undefined}>
      <label htmlFor={id}>{label}</label>
      <div className="calc-input-wrap">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          step={step}
          value={value === null || !Number.isFinite(value) ? '' : value}
          onChange={(event) => {
            const raw = event.target.value;
            onChange(raw === '' ? null : Number(raw));
          }}
        />
        {suffix && <span className="calc-suffix">{suffix}</span>}
      </div>
      {hint && <span className="portal-small portal-muted">{hint}</span>}
    </div>
  );
}

/** Redraw a canvas whenever the callback's dependencies change. */
function useCanvas(
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  height: number,
) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  const paint = useCallback(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const width = canvas.parentElement?.clientWidth ?? canvas.clientWidth;
    if (width <= 0) return;
    const ctx = setupCanvas(canvas, width, height);
    if (ctx) draw(ctx, width, height);
  }, [draw, height]);

  useEffect(() => {
    paint();
    const observer = new ResizeObserver(paint);
    if (ref.current?.parentElement) observer.observe(ref.current.parentElement);
    return () => observer.disconnect();
  }, [paint]);

  return ref;
}

export default function ClampCalculator() {
  const [input, setInput] = useState<ClampInput>(PRESETS[0]!.input);
  const [showOverrides, setShowOverrides] = useState(false);
  const [activePreset, setActivePreset] = useState(0);

  const result = useMemo(() => calculateClampForce(input, MACHINES), [input]);
  const verdict = methodVerdict(result);

  const patch = (next: Partial<ClampInput>) => setInput((current) => ({ ...current, ...next }));

  const patchPart = (index: number, next: Partial<PartInput>) =>
    setInput((current) => ({
      ...current,
      parts: current.parts.map((part, i) => (i === index ? { ...part, ...next } : part)),
    }));

  /* ---- charts ------------------------------------------------------- */
  const capacities = MACHINES.filter((machine) => machine.active).map((machine) => machine.shortTon);

  const ladderRef = useCanvas(
    (ctx, width, height) =>
      drawMachineLadder(ctx, {
        capacities,
        requirement: result.requirementShortTon,
        chosen: result.fit.machine?.shortTon ?? null,
        width,
        height,
      }),
    78,
  );

  const compareRef = useCanvas(
    (ctx, width, height) =>
      drawMethodComparison(ctx, {
        factor: result.withMarginFactorShortTon,
        pressure: result.withMarginPressureShortTon,
        width,
        height,
      }),
    78,
  );

  const stackRef = useCanvas(
    (ctx, width, height) =>
      drawAreaStack(ctx, {
        slices: [
          { label: 'Parts', value: result.partsAreaCm2, colour: '#c24d10' },
          { label: 'Runners', value: result.runnerAreaCm2, colour: '#e8631c' },
          { label: 'Sprue', value: Math.max(0, input.sprueAreaCm2), colour: '#ffc93c' },
          { label: 'Other', value: Math.max(0, input.otherAreaCm2), colour: '#8a8377' },
        ],
        width,
        height,
      }),
    58,
  );

  const curveRef = useCanvas(
    (ctx, width, height) =>
      drawForceCurve(ctx, {
        points: forceCurve(result, Math.max(result.totalAreaCm2 * 2.2, 100)),
        marker: { areaCm2: result.totalAreaCm2, shortTon: result.requirementShortTon },
        capacities,
        width,
        height,
      }),
    190,
  );

  const metric = result.requirementMetricTonf;

  return (
    <div className="calc-shell">
      {/* ------------------------------------------------------------ inputs */}
      <div className="calc-inputs">
        <div className="portal-card">
          <div className="calc-presets">
            <span className="portal-small portal-muted">Start from</span>
            {PRESETS.map((preset, index) => (
              <button
                key={preset.label}
                type="button"
                data-active={activePreset === index}
                title={preset.hint}
                onClick={() => {
                  setInput(preset.input);
                  setActivePreset(index);
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <h2 className="calc-section-title">Parts in the mould</h2>

          {input.parts.map((part, index) => (
            <div key={index} className="calc-part">
              <div className="calc-part-head">
                <input
                  className="calc-part-name"
                  value={part.name}
                  placeholder={`Part ${index + 1}`}
                  aria-label={`Part ${index + 1} name`}
                  onChange={(event) => patchPart(index, { name: event.target.value })}
                />
                {input.parts.length > 1 && (
                  <button
                    type="button"
                    className="calc-part-remove"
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

              <div className="calc-grid">
                <NumField
                  id={`len-${index}`}
                  label="Length"
                  suffix="mm"
                  value={part.lengthMm || null}
                  onChange={(value) => patchPart(index, { lengthMm: value ?? 0 })}
                />
                <NumField
                  id={`wid-${index}`}
                  label="Width"
                  suffix="mm"
                  value={part.widthMm || null}
                  onChange={(value) => patchPart(index, { widthMm: value ?? 0 })}
                />
                <NumField
                  id={`holes-${index}`}
                  label="Holes / windows"
                  suffix="cm²"
                  value={part.holeAreaCm2 || null}
                  hint="Plastic never fills these"
                  onChange={(value) => patchPart(index, { holeAreaCm2: value ?? 0 })}
                />
                <NumField
                  id={`cav-${index}`}
                  label="Cavities"
                  value={part.cavities}
                  min={1}
                  onChange={(value) => patchPart(index, { cavities: Math.max(1, Math.round(value ?? 1)) })}
                />
              </div>

              <details className="calc-details">
                <summary>Override this part&apos;s area</summary>
                <NumField
                  id={`area-${index}`}
                  label="Projected area per cavity"
                  suffix="cm²"
                  value={part.areaOverrideCm2}
                  hint="Use a CAD figure instead of length × width"
                  onChange={(value) => patchPart(index, { areaOverrideCm2: value })}
                />
              </details>
            </div>
          ))}

          <button
            type="button"
            className="portal-button portal-button-secondary"
            style={{ marginTop: 4 }}
            onClick={() =>
              setInput((current) => ({
                ...current,
                parts: [...current.parts, { ...emptyPart(), name: `Part ${current.parts.length + 1}` }],
              }))
            }
          >
            + Add a part
          </button>

          <h2 className="calc-section-title">Feed system</h2>
          <div className="calc-grid">
            <NumField
              id="runner"
              label="Runner per cavity"
              suffix="cm²"
              value={input.runnerPerCavityCm2 || null}
              onChange={(value) => patch({ runnerPerCavityCm2: value ?? 0 })}
            />
            <NumField
              id="sprue"
              label="Sprue, whole mould"
              suffix="cm²"
              value={input.sprueAreaCm2 || null}
              onChange={(value) => patch({ sprueAreaCm2: value ?? 0 })}
            />
          </div>

          <h2 className="calc-section-title">Difficulty</h2>
          <div className="calc-classes">
            {DIFFICULTY_CLASSES.map((entry) => (
              <button
                key={entry.label}
                type="button"
                className="calc-class"
                data-active={input.difficulty === entry.label}
                onClick={() => patch({ difficulty: entry.label })}
              >
                <strong>{entry.label}</strong>
                <span>{entry.factor} ton/in²</span>
                <em>{entry.typicalUse}</em>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="calc-overrides-toggle"
            aria-expanded={showOverrides}
            onClick={() => setShowOverrides((open) => !open)}
          >
            {showOverrides ? '− Hide' : '+'} Assumptions and overrides
          </button>

          {showOverrides && (
            <div className="calc-grid" style={{ marginTop: 10 }}>
              <NumField
                id="margin"
                label="Safety margin"
                suffix="%"
                value={Math.round(input.safetyMargin * 100)}
                onChange={(value) => patch({ safetyMargin: Math.max(0, value ?? 0) / 100 })}
              />
              <NumField
                id="factor-override"
                label="Factor override"
                suffix="ton/in²"
                value={input.factorOverride}
                step={0.1}
                hint={`Class says ${difficultyClass(input.difficulty).factor}`}
                onChange={(value) => patch({ factorOverride: value })}
              />
              <NumField
                id="pressure-override"
                label="Cavity pressure"
                suffix="bar"
                value={input.pressureOverride}
                hint="Measured, from a real sensor"
                onChange={(value) => patch({ pressureOverride: value })}
              />
              <NumField
                id="other"
                label="Other exposed area"
                suffix="cm²"
                value={input.otherAreaCm2 || null}
                onChange={(value) => patch({ otherAreaCm2: value ?? 0 })}
              />
            </div>
          )}
        </div>
      </div>

      {/* ----------------------------------------------------------- results */}
      <div className="calc-results">
        <div className="calc-hero">
          <p className="calc-hero-label">Clamp requirement</p>
          <div className="calc-hero-value">
            <strong>{result.incomplete ? '—' : Math.ceil(result.requirementShortTon)}</strong>
            <span>short ton</span>
          </div>
          <p className="calc-hero-sub">
            {result.incomplete
              ? 'Enter the part dimensions to calculate.'
              : `${metric.toFixed(1)} metric tonf · ${Math.round(input.safetyMargin * 100)}% safety margin included`}
          </p>

          <div className="calc-verdict" data-tone={verdict}>
            <span aria-hidden="true">{verdict === 'aligned' ? '✓' : verdict === 'review' ? '!' : '·'}</span>
            {methodMessage(result)}
          </div>

          <dl className="calc-dl">
            {[
              ['Parts', `${result.partsAreaCm2.toFixed(1)} cm²`],
              ['Runners', `${result.runnerAreaCm2.toFixed(1)} cm²`],
              ['Total projected area', `${result.totalAreaCm2.toFixed(1)} cm²`],
              ['In square inches', `${result.totalAreaIn2.toFixed(2)} in²`],
              ['Factor applied', `${result.factorUsed.toFixed(2)} ton/in²`],
              ['Cavity pressure', `${Math.round(result.pressureUsedBar)} bar`],
              ['By factor method', `${result.withMarginFactorShortTon.toFixed(1)} ton`],
              ['By pressure method', `${result.withMarginPressureShortTon.toFixed(1)} ton`],
            ].map(([term, value]) => (
              <div key={term} className="calc-dl-row">
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <section className="calc-chart">
          <div className="calc-chart-head">
            <h2>Which press to book</h2>
            <span className="portal-small portal-muted">
              {result.fit.machine
                ? `${result.fit.machine.id} · ${Math.round(result.fit.utilisation * 100)}% used`
                : result.fit.overCapacity
                  ? 'No active press is big enough'
                  : 'Add a press to the list'}
            </span>
          </div>
          <canvas ref={ladderRef} role="img" aria-label={`Requirement ${Math.ceil(result.requirementShortTon)} short ton; press ${result.fit.machine?.shortTon ?? 'none'} ton.`} />
          {result.fit.machine && (
            <p className="calc-caption">
              <strong>{result.fit.machine.shortTon} ton</strong> press, tie bars{' '}
              {result.fit.machine.tieBarWidthMm} × {result.fit.machine.tieBarHeightMm} mm
              {result.fit.next ? ` · next size up is ${result.fit.next.shortTon} ton` : ''}
            </p>
          )}
        </section>

        <div className="calc-chart-row">
          <section className="calc-chart">
            <div className="calc-chart-head">
              <h2>Two methods</h2>
              <span className="portal-small portal-muted">with margin</span>
            </div>
            <canvas ref={compareRef} role="img" aria-label={`Factor method ${result.withMarginFactorShortTon.toFixed(1)} ton; pressure method ${result.withMarginPressureShortTon.toFixed(1)} ton.`} />
          </section>

          <section className="calc-chart">
            <div className="calc-chart-head">
              <h2>Where the area comes from</h2>
            </div>
            <canvas ref={stackRef} role="img" aria-label={`Parts ${result.partsAreaCm2.toFixed(1)} cm²; runners ${result.runnerAreaCm2.toFixed(1)} cm².`} />
          </section>
        </div>

        <section className="calc-chart">
          <div className="calc-chart-head">
            <h2>What the next part will need</h2>
            <span className="portal-small portal-muted">requirement against projected area</span>
          </div>
          <canvas ref={curveRef} role="img" aria-label="Clamp requirement rising with projected area, for both methods." />
        </section>

        {result.parts.length > 1 && (
          <section className="calc-chart">
            <div className="calc-chart-head">
              <h2>Per-part breakdown</h2>
            </div>
            <table className="calc-table">
              <thead>
                <tr>
                  <th>Part</th>
                  <th>Cavities</th>
                  <th>Area / cavity</th>
                  <th>Total</th>
                  <th>Share</th>
                </tr>
              </thead>
              <tbody>
                {result.parts.map((part) => (
                  <tr key={part.name}>
                    <td>{part.name || '—'}</td>
                    <td>{part.cavities}</td>
                    <td>{part.areaPerCavityCm2.toFixed(1)} cm²</td>
                    <td>{part.totalCm2.toFixed(1)} cm²</td>
                    <td>{Math.round(part.share * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <p className="portal-small portal-muted">
          This is an estimate. Confirm it with a clamp reduction study on the press before
          the mould is signed off — the calculator says what to book, not what the process
          will tolerate.
        </p>
      </div>
    </div>
  );
}

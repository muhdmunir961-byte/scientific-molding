'use client';

/**
 * Clamp force calculator.
 *
 * ── Design decisions worth stating ──────────────────────────────────────
 * 1. **Live, not submitted.** The number moves while the assumption changes.
 *    A calculator with a submit button is a form, and the whole value here is
 *    seeing the consequence of an input.
 * 2. **Both methods visible.** The trainer's workbook compares a material
 *    factor against an effective cavity pressure. Showing one number hides
 *    which assumption produced it; showing the divergence turns the tool into
 *    a check.
 * 3. **The chart answers the real question.** An engineer does not need a bar
 *    chart of two numbers — they need "which machine do I book?". So the chart
 *    is a machine-size ladder with the requirement marked on it.
 * 4. **Every number is also text.** The bar is a second cue, never the only
 *    one.
 */

import { useMemo, useState } from 'react';

import {
  calculateClampForce,
  CLAMP_MARGIN,
  DIFFICULTY_CLASSES,
  MACHINE_TONNAGES,
  MATERIAL_FACTORS,
} from '@/lib/portal/clamp';

const DEFAULTS = {
  lengthMm: 200,
  widthMm: 150,
  cavities: 1,
  holeAreaCm2: 0,
  runnerAreaPerCavityCm2: 2,
  sprueAreaCm2: 3,
  material: 'ABS',
  difficulty: DIFFICULTY_CLASSES[1]!.label,
};

const PRESETS = [
  { label: 'ABS enclosure, 1 cavity', values: { lengthMm: 200, widthMm: 150, cavities: 1, holeAreaCm2: 0, runnerAreaPerCavityCm2: 2, sprueAreaCm2: 3, material: 'ABS', difficulty: DIFFICULTY_CLASSES[1]!.label } },
  { label: 'PP thin-wall lid, 4 cavities', values: { lengthMm: 120, widthMm: 90, cavities: 4, holeAreaCm2: 0, runnerAreaPerCavityCm2: 1.5, sprueAreaCm2: 4, material: 'PP', difficulty: DIFFICULTY_CLASSES[2]!.label } },
  { label: 'PC lens, 2 cavities', values: { lengthMm: 90, widthMm: 70, cavities: 2, holeAreaCm2: 0, runnerAreaPerCavityCm2: 1, sprueAreaCm2: 2.5, material: 'PC', difficulty: DIFFICULTY_CLASSES[1]!.label } },
];

function NumberField({
  id,
  label,
  hint,
  value,
  onChange,
  min = 0,
  step = 1,
}: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  step?: number;
}) {
  return (
    <div className="portal-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {hint && <span className="portal-small portal-muted">{hint}</span>}
    </div>
  );
}

/**
 * Machine ladder chart.
 *
 * The requirement is drawn as a marker on a logarithmic-ish scale of standard
 * tonnages, so the eye lands on "this machine or the next one up" rather than
 * comparing two bars.
 */
function MachineLadder({ requirement, machine }: { requirement: number; machine: number }) {
  const max = MACHINE_TONNAGES[MACHINE_TONNAGES.length - 1]!;
  const position = (value: number) => `${Math.min(100, (value / max) * 100)}%`;

  return (
    <section className="calc-chart" aria-label="Machine tonnage ladder">
      <div className="calc-chart-head">
        <h2>Which machine to book</h2>
        <span className="portal-small portal-muted">
          requirement with {Math.round(CLAMP_MARGIN * 100)}% margin: <strong>{requirement} ton</strong>
        </span>
      </div>

      <div className="calc-ladder" role="img" aria-label={`Requirement ${requirement} short tons; book a ${machine} ton machine.`}>
        <div className="calc-ladder-track">
          <div className="calc-ladder-fill" style={{ width: position(requirement) }} />
          <div className="calc-ladder-marker" style={{ left: position(requirement) }}>
            <span>{requirement}t</span>
          </div>
        </div>

        <div className="calc-ladder-scale">
          {MACHINE_TONNAGES.map((ton) => (
            <span
              key={ton}
              data-active={ton === machine}
              data-passed={ton < requirement}
              style={{ left: position(ton) }}
            >
              {ton}
            </span>
          ))}
        </div>
      </div>

      <div className="calc-callout">
        <strong>{machine} ton</strong>
        <span>smallest standard machine above the requirement</span>
      </div>
    </section>
  );
}

/** Split of the projected area, as a stacked bar. */
function AreaBreakdown({
  part,
  runner,
  sprue,
}: {
  part: number;
  runner: number;
  sprue: number;
}) {
  const total = Math.max(1, part + runner + sprue);
  const parts = [
    { label: 'Part', value: part, colour: '#e8631c' },
    { label: 'Runner', value: runner, colour: '#ffc93c' },
    { label: 'Sprue', value: sprue, colour: '#6b6b63' },
  ];

  return (
    <section className="calc-chart" aria-label="Projected area breakdown">
      <div className="calc-chart-head">
        <h2>Where the area comes from</h2>
        <span className="portal-small portal-muted">{total.toFixed(1)} cm² total</span>
      </div>

      <div className="calc-stack" role="img" aria-label={parts.map((p) => `${p.label} ${p.value.toFixed(1)} cm²`).join(', ')}>
        {parts.map((entry) => (
          <div
            key={entry.label}
            style={{ width: `${(entry.value / total) * 100}%`, background: entry.colour }}
            title={`${entry.label}: ${entry.value.toFixed(1)} cm²`}
          />
        ))}
      </div>

      <ul className="calc-legend">
        {parts.map((entry) => (
          <li key={entry.label}>
            <span style={{ background: entry.colour }} aria-hidden="true" />
            {entry.label}
            <strong>{entry.value.toFixed(1)} cm²</strong>
            <em>{Math.round((entry.value / total) * 100)}%</em>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ClampCalculator() {
  const [form, setForm] = useState(DEFAULTS);

  const result = useMemo(
    () =>
      calculateClampForce({
        lengthMm: form.lengthMm,
        widthMm: form.widthMm,
        cavities: form.cavities,
        holeAreaCm2: form.holeAreaCm2,
        runnerAreaPerCavityCm2: form.runnerAreaPerCavityCm2,
        sprueAreaCm2: form.sprueAreaCm2,
        material: form.material,
        difficulty: form.difficulty,
      }),
    [form],
  );

  const set = (patch: Partial<typeof DEFAULTS>) => setForm((current) => ({ ...current, ...patch }));

  const runnerTotal = form.runnerAreaPerCavityCm2 * Math.max(1, form.cavities);
  const divergence = Math.abs(result.differencePercent);
  const divergenceTone = divergence > 25 ? 'orange' : 'green';

  return (
    <div className="calc-shell">
      <div className="calc-inputs">
        <div className="portal-card">
          <div className="calc-presets">
            <span className="portal-small portal-muted">Start from</span>
            {PRESETS.map((preset) => (
              <button key={preset.label} type="button" onClick={() => setForm(preset.values)}>
                {preset.label}
              </button>
            ))}
          </div>

          <h2 className="calc-section-title">Mould and part</h2>
          <div className="calc-grid">
            <NumberField id="length" label="Length (mm)" value={form.lengthMm} onChange={(value) => set({ lengthMm: value })} min={1} />
            <NumberField id="width" label="Width (mm)" value={form.widthMm} onChange={(value) => set({ widthMm: value })} min={1} />
            <NumberField id="cavities" label="Cavities" value={form.cavities} onChange={(value) => set({ cavities: Math.max(1, Math.round(value)) })} min={1} />
            <NumberField id="holes" label="Hole area (cm²)" hint="Subtracted from the envelope" value={form.holeAreaCm2} onChange={(value) => set({ holeAreaCm2: value })} />
            <NumberField id="runner" label="Runner per cavity (cm²)" value={form.runnerAreaPerCavityCm2} onChange={(value) => set({ runnerAreaPerCavityCm2: value })} />
            <NumberField id="sprue" label="Sprue, whole mould (cm²)" value={form.sprueAreaCm2} onChange={(value) => set({ sprueAreaCm2: value })} />
          </div>

          <h2 className="calc-section-title">Material and difficulty</h2>
          <div className="calc-grid">
            <div className="portal-field">
              <label htmlFor="material">Material</label>
              <select id="material" value={form.material} onChange={(event) => set({ material: event.target.value })}>
                {MATERIAL_FACTORS.map((entry) => (
                  <option key={entry.material} value={entry.material}>
                    {entry.material} — {entry.factor} ton/in²
                  </option>
                ))}
              </select>
            </div>

            <div className="portal-field">
              <label htmlFor="difficulty">Part difficulty</label>
              <select id="difficulty" value={form.difficulty} onChange={(event) => set({ difficulty: event.target.value })}>
                {DIFFICULTY_CLASSES.map((entry) => (
                  <option key={entry.label} value={entry.label}>
                    {entry.label} — ×{entry.factor}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button type="button" className="portal-button portal-button-secondary" onClick={() => setForm(DEFAULTS)} style={{ marginTop: 4 }}>
            Reset
          </button>
        </div>
      </div>

      <div className="calc-results">
        <div className="calc-hero">
          <p className="calc-hero-label">Recommended clamp force</p>
          <div className="calc-hero-value">
            <strong>{result.recommendedTon}</strong>
            <span>short tons</span>
          </div>
          <p className="calc-hero-sub">
            ≈ {result.metricTonnes.toFixed(1)} metric tonnes · {result.withMarginTon} ton with{' '}
            {Math.round(CLAMP_MARGIN * 100)}% margin · rounded to the next 5 ton
          </p>

          <dl className="calc-dl">
            {[
              ['Projected part area', `${result.partAreaCm2.toFixed(1)} cm²`],
              ['Total projected area', `${result.totalAreaCm2.toFixed(1)} cm²`],
              ['Total in square inches', `${result.totalAreaIn2.toFixed(2)} in²`],
              ['Factor used', `${result.factorUsed.toFixed(2)} ton/in²`],
              ['Effective cavity pressure', `${result.pressureBar} bar`],
              ['Force by factor method', `${result.forceByFactorTon.toFixed(1)} ton`],
              ['Force by pressure method', `${result.forceByPressureTon.toFixed(1)} ton`],
            ].map(([label, value]) => (
              <div key={label} className="calc-dl-row">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>

          <div className="portal-badge" data-tone={divergenceTone} style={{ marginTop: 16, display: 'inline-flex' }}>
            Methods differ by {result.differencePercent.toFixed(1)}%
          </div>
        </div>

        <MachineLadder requirement={result.withMarginTon} machine={result.nextMachineTon} />

        <AreaBreakdown
          part={result.partAreaCm2 * Math.max(1, form.cavities)}
          runner={runnerTotal}
          sprue={form.sprueAreaCm2}
        />

        <p className="portal-small portal-muted">
          The factor method scales a material constant by part difficulty. The pressure
          method multiplies area by an effective cavity pressure. When they disagree by
          more than about 25%, one input is usually wrong — check the area first.
        </p>
      </div>
    </div>
  );
}

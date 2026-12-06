'use client';

/**
 * Clamp force calculator — the interactive form.
 *
 * Everything updates as the member types: no submit button, because a
 * calculator that needs a submit is a form, and the point of this page is to
 * see the number move while the assumption changes.
 */

import { useMemo, useState } from 'react';

import { calculateClampForce, DIFFICULTY_CLASSES, MATERIAL_FACTORS } from '@/lib/portal/clamp';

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

  const divergence = Math.abs(result.differencePercent);
  const divergenceTone = divergence > 25 ? 'orange' : 'green';

  return (
    <div className="portal-grid portal-grid-2" style={{ alignItems: 'start' }}>
      <section className="portal-card">
        <h2 style={{ fontFamily: 'var(--font-poppins)', fontSize: 15, margin: '0 0 14px' }}>
          Mould and part
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <NumberField
            id="length"
            label="Overall length (mm)"
            value={form.lengthMm}
            onChange={(value) => set({ lengthMm: value })}
            min={1}
          />
          <NumberField
            id="width"
            label="Overall width (mm)"
            value={form.widthMm}
            onChange={(value) => set({ widthMm: value })}
            min={1}
          />
          <NumberField
            id="cavities"
            label="Cavities"
            value={form.cavities}
            onChange={(value) => set({ cavities: Math.max(1, Math.round(value)) })}
            min={1}
          />
          <NumberField
            id="holes"
            label="Hole / window area (cm²)"
            hint="Subtracted from the envelope"
            value={form.holeAreaCm2}
            onChange={(value) => set({ holeAreaCm2: value })}
          />
          <NumberField
            id="runner"
            label="Runner area per cavity (cm²)"
            value={form.runnerAreaPerCavityCm2}
            onChange={(value) => set({ runnerAreaPerCavityCm2: value })}
          />
          <NumberField
            id="sprue"
            label="Sprue area, whole mould (cm²)"
            value={form.sprueAreaCm2}
            onChange={(value) => set({ sprueAreaCm2: value })}
          />
        </div>

        <div className="portal-field" style={{ marginTop: 12 }}>
          <label htmlFor="material">Material</label>
          <select
            id="material"
            value={form.material}
            onChange={(event) => set({ material: event.target.value })}
          >
            {MATERIAL_FACTORS.map((entry) => (
              <option key={entry.material} value={entry.material}>
                {entry.material} — {entry.factor} ton/in²
              </option>
            ))}
          </select>
        </div>

        <div className="portal-field">
          <label htmlFor="difficulty">Part difficulty</label>
          <select
            id="difficulty"
            value={form.difficulty}
            onChange={(event) => set({ difficulty: event.target.value })}
          >
            {DIFFICULTY_CLASSES.map((entry) => (
              <option key={entry.label} value={entry.label}>
                {entry.label} — ×{entry.factor}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="portal-button portal-button-secondary"
          style={{ marginTop: 6 }}
          onClick={() => setForm(DEFAULTS)}
        >
          Reset to example
        </button>
      </section>

      <section className="portal-card" style={{ background: '#241f1b', color: '#f6f1e7' }}>
        <p style={{ margin: 0, fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'rgba(246,241,231,.6)' }}>
          Recommended clamp force
        </p>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, margin: '6px 0 2px' }}>
          <strong style={{ fontFamily: 'var(--font-poppins)', fontSize: 42, lineHeight: 1, letterSpacing: '-0.03em' }}>
            {result.recommendedTon}
          </strong>
          <span style={{ fontSize: 14, color: 'rgba(246,241,231,.7)' }}>short tons</span>
        </div>
        <p style={{ margin: '0 0 20px', fontSize: 12.5, color: 'rgba(246,241,231,.66)' }}>
          ≈ {result.metricTonnes.toFixed(1)} metric tonnes · rounded up to the next 5 ton
        </p>

        <dl style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '9px 16px', margin: 0, fontSize: 12.5 }}>
          {[
            ['Projected part area', `${result.partAreaCm2.toFixed(1)} cm²`],
            ['Total projected area', `${result.totalAreaCm2.toFixed(1)} cm²`],
            ['Total in square inches', `${result.totalAreaIn2.toFixed(2)} in²`],
            ['Factor used', `${result.factorUsed.toFixed(2)} ton/in²`],
            ['Effective cavity pressure', `${result.pressureBar} bar`],
            ['Force by factor method', `${result.forceByFactorTon.toFixed(1)} ton`],
            ['Force by pressure method', `${result.forceByPressureTon.toFixed(1)} ton`],
          ].map(([label, value]) => (
            <div key={label} style={{ display: 'contents' }}>
              <dt style={{ color: 'rgba(246,241,231,.6)' }}>{label}</dt>
              <dd style={{ margin: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{value}</dd>
            </div>
          ))}
        </dl>

        <div
          className="portal-badge"
          data-tone={divergenceTone}
          style={{ marginTop: 18, display: 'inline-flex' }}
        >
          Methods differ by {result.differencePercent.toFixed(1)}%
        </div>
      </section>
    </div>
  );
}

import Link from 'next/link';

import { DIFFICULTY_CLASSES, loadMachines, toMetricTonf } from '@/lib/portal/clamp';

import ClampCalculator from './ClampCalculator';

export const metadata = {
  title: 'Clamp force calculator — Scientific Molding portal',
  robots: { index: false, follow: false },
};

/**
 * Clamp force calculator.
 *
 * A tool page rather than a downloaded workbook: the arithmetic, the material
 * factors and the worked example are all visible, and the member can see how
 * the two methods diverge instead of trusting one hidden number.
 */
export default function ClampForcePage() {
  return (
    <>
      <Link className="portal-back" href="/portal/tools">
        ← Tools
      </Link>

      <p className="portal-eyebrow">Tool · machine and mould</p>
      <h1 className="portal-title">Clamp force calculator</h1>
      <p className="portal-lead">
        Two independent methods — a material factor and an effective cavity
        pressure — with the difference shown rather than hidden. The calculator
        is on the left; the sheet on the right is what you print and file.
      </p>

      <ClampCalculator />

      <section className="portal-section">
        <div className="portal-section-head">
          <h2>How to use it</h2>
        </div>

        <div className="portal-grid portal-grid-2">
          <div className="portal-card">
            <h3 style={{ fontFamily: 'var(--font-poppins)', fontSize: 14, margin: '0 0 10px' }}>
              1. Measure the part, not the mould
            </h3>
            <p className="portal-small" style={{ margin: 0, lineHeight: 1.6 }}>
              Overall length and width are the part envelope in millimetres.
              Subtract any through-hole or window that plastic never fills — that
              area carries no opening force, and leaving it in overstates the
              answer.
            </p>
          </div>

          <div className="portal-card">
            <h3 style={{ fontFamily: 'var(--font-poppins)', fontSize: 14, margin: '0 0 10px' }}>
              2. Add the feed system
            </h3>
            <p className="portal-small" style={{ margin: 0, lineHeight: 1.6 }}>
              Runners and sprue are projected area too. Per-cavity runner area is
              multiplied by the cavity count; the sprue is counted once for the
              whole mould.
            </p>
          </div>

          <div className="portal-card">
            <h3 style={{ fontFamily: 'var(--font-poppins)', fontSize: 14, margin: '0 0 10px' }}>
              3. Pick the difficulty class
            </h3>
            <p className="portal-small" style={{ margin: 0, lineHeight: 1.6 }}>
              Thick PE with a large gate is not the same job as PC-GF with a small
              gate and high pack. The class sets both the factor and the equivalent
              cavity pressure, so the two methods start from the same assumption.
            </p>
          </div>

          <div className="portal-card">
            <h3 style={{ fontFamily: 'var(--font-poppins)', fontSize: 14, margin: '0 0 10px' }}>
              4. Read the press, then confirm on the press
            </h3>
            <p className="portal-small" style={{ margin: 0, lineHeight: 1.6 }}>
              The ladder names the smallest active press that covers the
              requirement. Book that one, then run a clamp reduction study during
              the trial. The calculator says what to book, not what the process
              will tolerate.
            </p>
          </div>
        </div>
      </section>

      <section className="portal-section">
        <div className="portal-section-head">
          <h2>Where the numbers come from</h2>
        </div>

        <div className="portal-card">
          <p className="portal-small" style={{ margin: '0 0 12px', lineHeight: 1.65 }}>
            The model is ported from the trainer&apos;s workbook
            (<code>clamp-force-calculator-v2026.xlsx</code>): the five difficulty
            bands, the unit constants and the whole calculation chain. Two faults in
            the workbook were corrected rather than copied — the pressure constant
            was 93.6× too large, and the pressure method divided by 2000 where it
            needed 0.907. Left alone, those made the second method report 14 ton
            where the correct answer is 331, so the workbook&apos;s own review flag
            fired on every input.
          </p>
          <p className="portal-small" style={{ margin: 0, lineHeight: 1.65 }}>
            With both corrected, the two methods agree whenever the pressure is
            derived from the factor — they are the same statement in different
            units. They diverge only when a measured cavity pressure is entered,
            which is the check worth making.
          </p>
        </div>
      </section>

      <section className="portal-section">
        <div className="portal-section-head">
          <h2>The difficulty bands</h2>
        </div>

        <table className="calc-table">
          <thead>
            <tr>
              <th>Class</th>
              <th>Factor</th>
              <th>Equivalent pressure</th>
              <th>Typical use</th>
            </tr>
          </thead>
          <tbody>
            {DIFFICULTY_CLASSES.map((entry) => (
              <tr key={entry.label}>
                <td>{entry.label}</td>
                <td>{entry.factor} ton/in²</td>
                <td>{Math.round(entry.pressureBar)} bar</td>
                <td style={{ fontWeight: 400 }}>{entry.typicalUse}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="portal-section">
        <div className="portal-section-head">
          <h2>Press list</h2>
          <span className="portal-small portal-muted">only active presses are suggested</span>
        </div>

        <table className="calc-table">
          <thead>
            <tr>
              <th>Press</th>
              <th>Clamp</th>
              <th>Metric</th>
              <th>Tie bars</th>
              <th>Active</th>
            </tr>
          </thead>
          <tbody>
            {loadMachines().map((machine) => (
              <tr key={machine.id}>
                <td>{machine.id}</td>
                <td>{machine.shortTon} ton</td>
                <td>{toMetricTonf(machine.shortTon).toFixed(0)} tonf</td>
                <td>
                  {machine.tieBarWidthMm} × {machine.tieBarHeightMm} mm
                </td>
                <td style={{ fontWeight: 400 }}>{machine.active ? 'yes' : 'no'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="portal-small portal-muted" style={{ marginTop: 10 }}>
          These are the sample presses from the workbook, which marks them
          &ldquo;sample only — replace&rdquo;. The plant&apos;s real list belongs in
          <code> content/portal/machines.json</code>.
        </p>
      </section>
    </>
  );
}

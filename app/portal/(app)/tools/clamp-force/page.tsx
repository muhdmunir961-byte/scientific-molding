import Link from 'next/link';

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
        pressure — with the difference shown rather than hidden. Change a field
        and every number updates.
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
              3. Choose the material honestly
            </h3>
            <p className="portal-small" style={{ margin: 0, lineHeight: 1.6 }}>
              The factor is a starting point for the polymer family. A
              glass-filled grade, a very thin wall or a long flow path all push
              the real requirement up — that is what the difficulty class is for.
            </p>
          </div>

          <div className="portal-card">
            <h3 style={{ fontFamily: 'var(--font-poppins)', fontSize: 14, margin: '0 0 10px' }}>
              4. Read the divergence
            </h3>
            <p className="portal-small" style={{ margin: 0, lineHeight: 1.6 }}>
              When the two methods differ by more than about 25%, one of the
              inputs is probably wrong — a mis-measured area, an unusual pressure
              or an over-generous factor. Treat it as a check, not a nuisance.
            </p>
          </div>
        </div>

        <div className="portal-notice" style={{ marginTop: 18 }}>
          <strong>This is a planning tool, not a substitute for a mould trial.</strong>{' '}
          Clamp force is confirmed on the machine: increase tonnage until flash
          stops appearing, then verify the part and the mould are not being
          over-clamped. The calculator tells you which machine to book, not what
          to run.
        </div>
      </section>
    </>
  );
}

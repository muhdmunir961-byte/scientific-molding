import Link from 'next/link';

export const metadata = {
  title: 'Tools — Scientific Molding portal',
  robots: { index: false, follow: false },
};

/**
 * Tools index.
 *
 * One entry today. It exists as a page rather than a direct link so a second
 * tool (a drying calculator, a cooling-time estimate) has an obvious home and
 * the dashboard has one destination to point at.
 */
export default function ToolsPage() {
  return (
    <>
      <p className="portal-eyebrow">Tools</p>
      <h1 className="portal-title">Engineering tools</h1>
      <p className="portal-lead">
        The calculations that come up on the floor, in the browser — no spreadsheet
        to open, no file to download.
      </p>

      <div className="portal-rows">
        <Link className="portal-row" href="/portal/tools/clamp-force" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="portal-row-main">
            <strong>Clamp force calculator</strong>
            <p>
              Projected area, cavity count, runner and sprue, material factor and
              effective pressure — with both methods compared.
            </p>
          </div>
          <span className="portal-row-side">Open →</span>
        </Link>
      </div>

      <p className="portal-small portal-muted" style={{ marginTop: 18 }}>
        The original Excel workbook is still in the library if you need to hand a
        file to a customer.
      </p>
    </>
  );
}

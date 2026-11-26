import type { Metadata } from 'next';

import './portal.css';

export const metadata: Metadata = {
  title: 'Member portal — Scientific Molding Training Series',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * Portal root layout.
 *
 * Deliberately outside the marketing header and entrance animation: a member
 * signing in to check a job sheet is not arriving at the home page, and the
 * portal must never be indexed or announced to a search engine.
 */
export default function PortalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="portal-root">{children}</div>;
}

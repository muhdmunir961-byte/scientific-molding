import type { Metadata } from 'next';

import PortalAdminNav from './PortalAdminNav';
import './admin-portal.css';

export const metadata: Metadata = {
  title: 'Portal — Scientific Molding admin',
  robots: { index: false, follow: false },
};

/**
 * Portal management shell.
 *
 * Sits inside the existing admin layout, so the panel masthead and the
 * sign-out control are already on screen. This adds only the portal's own
 * navigation strip and its table styles.
 */
export default function PortalAdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <PortalAdminNav />
      {children}
    </>
  );
}

'use client';

/**
 * Shared navigation for the portal managers.
 *
 * The admin masthead deliberately stays short (four destinations); the portal
 * has six managers, so they get their own strip rather than making the main
 * header wrap on a laptop.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/admin/portal', label: 'Members' },
  { href: '/admin/portal/videos', label: 'Videos' },
  { href: '/admin/portal/library', label: 'Library' },
  { href: '/admin/portal/jobs', label: 'Jobs' },
  { href: '/admin/portal/submissions', label: 'Submissions' },
  { href: '/admin/portal/forum', label: 'Forum' },
  { href: '/admin/portal/quizzes', label: 'Quizzes' },
] as const;

export default function PortalAdminNav() {
  const pathname = usePathname();

  return (
    <nav className="ap-nav" aria-label="Portal management">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={pathname === link.href ? 'page' : undefined}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

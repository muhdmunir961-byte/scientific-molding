/**
 * Portal navigation and account menu.
 *
 * Client-side only for two things the server cannot know: which link is the
 * current page (`usePathname`) and when a sign-out request has finished. The
 * member's identity is passed in from the server so this component never
 * queries for it.
 */

'use client';

import Link from 'next/link';

import BrandMark from '@/components/shared/BrandMark';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

const LINKS = [
  { href: '/portal', label: 'Dashboard' },
  { href: '/portal/modules', label: 'Modules' },
  { href: '/portal/library', label: 'Library' },
  { href: '/portal/tools', label: 'Tools' },
  { href: '/portal/forum', label: 'Forum' },
  { href: '/portal/jobs', label: 'Jobs' },
  { href: '/portal/profile', label: 'Profile' },
] as const;

export default function PortalHeader({
  name,
  role,
  picture,
}: {
  name: string;
  role: string;
  picture: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const isCurrent = (href: string): boolean =>
    href === '/portal' ? pathname === '/portal' : pathname.startsWith(href);

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch('/api/portal/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/portal/login');
      router.refresh();
    }
  }

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <header className="portal-header">
      <div className="portal-header-inner">
        <Link className="portal-brand" href="/portal" aria-label="Scientific Molding portal home">
          <BrandMark size={34} className="portal-brand-mark" />
          <span className="portal-brand-copy">
            <strong>Scientific Molding</strong>
            <span>Member portal</span>
          </span>
        </Link>

        <nav className="portal-nav" aria-label="Portal">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isCurrent(link.href) ? 'page' : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="portal-user">
          {picture ? (
            // Google avatar URLs are already sized; plain img avoids an
            // optimizer round-trip for a 32px circle.
            // eslint-disable-next-line @next/next/no-img-element
            <img className="portal-avatar" src={picture} alt="" width={32} height={32} />
          ) : (
            <span className="portal-avatar-fallback" aria-hidden="true">{initials || 'M'}</span>
          )}
          <div>
            <div className="portal-user-name">{name}</div>
            <div className="portal-user-role">{role}</div>
          </div>
          <button
            type="button"
            className="portal-button portal-button-ghost"
            onClick={signOut}
            disabled={signingOut}
            title="Sign out"
          >
            {signingOut ? '…' : 'Sign out'}
          </button>
        </div>
      </div>
    </header>
  );
}

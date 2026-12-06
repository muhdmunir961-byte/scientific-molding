import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import BrandMark from '@/components/shared/BrandMark';
import { isGoogleConfigured, isPortalDbConfigured } from '@/lib/portal/config';
import { currentAccess } from '@/lib/portal/guard';

import LoginForm from './LoginForm';

export const metadata: Metadata = {
  title: 'Sign in — Scientific Molding portal',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

const ERROR_MESSAGES: Record<string, string> = {
  'google-unconfigured':
    'Google sign-in is not connected yet.',
  cancelled: 'Sign-in was cancelled. Try again when you are ready.',
  state: 'That sign-in link expired. Please start again.',
  signin: 'Google could not confirm the sign-in. Please try again.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await currentAccess();
  if (session) redirect(session.state === 'active' ? '/portal' : '/portal/pending');

  const { error } = await searchParams;
  const message = error ? ERROR_MESSAGES[error] ?? 'Sign-in failed. Please try again.' : '';

  return (
    <div className="portal-auth">
      <div className="portal-auth-card">
        <Link className="portal-brand" href="/">
          <BrandMark size={34} className="portal-brand-mark" />
          <span className="portal-brand-copy">
            <strong>Scientific Molding</strong>
            <span>Member portal</span>
          </span>
        </Link>

        <h1>Sign in</h1>
        <p>
          Use the Google account your training was registered under.
        </p>

        {message && <div className="portal-notice" data-tone="error" role="alert" style={{ marginBottom: 18 }}>{message}</div>}

        {!isPortalDbConfigured() && (
          <div className="portal-notice" data-tone="error" style={{ marginBottom: 18 }}>
            The portal datastore is not configured yet. An administrator needs to
            add the Cloudflare D1 variables.
          </div>
        )}

        <LoginForm googleEnabled={isGoogleConfigured()} />
      </div>
    </div>
  );
}

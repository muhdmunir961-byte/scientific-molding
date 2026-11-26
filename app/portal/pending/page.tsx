import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { isGoogleConfigured } from '@/lib/portal/config';
import { currentAccess } from '@/lib/portal/guard';
import { accessMessage, formatDate } from '@/lib/portal/users';

import SignOutButton from './SignOutButton';

export const metadata: Metadata = {
  title: 'Access status — Scientific Molding portal',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

/**
 * The waiting room.
 *
 * Every state that is not `active` lands here, so a member always sees the
 * reason and the dates rather than being bounced back to a login form that
 * would accept their password and refuse entry again.
 */
export default async function PendingPage() {
  const access = await currentAccess();
  if (!access) redirect('/portal/login');
  if (access.state === 'active') redirect('/portal');

  const { user, state } = access;
  const tone = state === 'rejected' || state === 'suspended' ? 'error' : 'default';

  return (
    <div className="portal-auth">
      <div className="portal-auth-card">
        <Link className="portal-brand" href="/">
          <span className="portal-brand-mark" aria-hidden="true">SM</span>
          <span className="portal-brand-copy">
            <strong>Scientific Molding</strong>
            <span>Member portal</span>
          </span>
        </Link>

        <h1>{state === 'pending' ? 'Almost there' : 'Access not active'}</h1>
        <p>
          Signed in as <strong>{user.email}</strong>. {accessMessage(user, state)}.
        </p>

        <div className="portal-notice" data-tone={tone} style={{ marginBottom: 18 }}>
          {state === 'pending' &&
            'The trainer reviews each account before activating it. You will be able to sign in with this same account once approved — no new invitation is needed.'}
          {state === 'not_started' &&
            `Your access opens on ${formatDate(user.access_start)}. Sign in again on that date.`}
          {state === 'expired' &&
            `Your access window closed on ${formatDate(user.access_end)}. Contact the trainer to extend it.`}
          {state === 'suspended' &&
            'Access is paused. Contact the trainer if you believe this is a mistake.'}
          {state === 'rejected' && 'This account was declined. Contact the trainer if you believe this is a mistake.'}
        </div>

        <dl className="portal-small" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', margin: '0 0 22px' }}>
          <dt className="portal-muted">Role</dt>
          <dd style={{ margin: 0, textTransform: 'capitalize' }}>{user.role}</dd>
          <dt className="portal-muted">Access from</dt>
          <dd style={{ margin: 0 }}>{formatDate(user.access_start)}</dd>
          <dt className="portal-muted">Access until</dt>
          <dd style={{ margin: 0 }}>{formatDate(user.access_end)}</dd>
        </dl>

        {!isGoogleConfigured() && state === 'pending' && (
          <p className="portal-small portal-muted" style={{ marginBottom: 16 }}>
            Keep your access code: until Google sign-in is connected, it is how you
            return to this page to check your status.
          </p>
        )}

        <SignOutButton />
      </div>
    </div>
  );
}

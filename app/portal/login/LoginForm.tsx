'use client';

/**
 * Sign-in form — Google only.
 *
 * ── What used to be here, and why it is gone ────────────────────────────
 * Two other paths lived on this screen: a one-time access code issued from the
 * admin panel, and (during setup) the admin password through a demo endpoint.
 *
 * Both were removed deliberately:
 *
 *   - the **demo** path let the admin password open a member account. One
 *     leaked password then reached member data as well as the panel, which is a
 *     blast radius no product needs once Google works;
 *   - the **code** path existed to onboard people before Google credentials
 *     existed. It is now a second way in that nobody monitors, and it made the
 *     screen ask a member to choose between two identities.
 *
 * The owner's address goes into the member list from the admin panel, and that
 * is the only way an account is created. So the screen asks one question and
 * offers one answer.
 */

export default function LoginForm({ googleEnabled }: { googleEnabled: boolean }) {
  return (
    <>
      {googleEnabled ? (
        <a
          className="portal-button portal-button-google"
          href="/api/portal/auth/google"
          style={{ width: '100%' }}
        >
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.6 30.2.5 24 .5 14.6.5 6.5 5.9 2.6 13.8l7.8 6c1.9-5.6 7.1-10.3 13.6-10.3z" />
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
            <path fill="#FBBC05" d="M10.4 28.2a14.6 14.6 0 010-8.4l-7.8-6A24 24 0 000 24c0 3.9.9 7.5 2.6 10.8l7.8-6.6z" />
            <path fill="#34A853" d="M24 47.5c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2.1 1.4-4.7 2.2-7.7 2.2-6.5 0-11.7-4.7-13.6-10.2l-7.8 6C6.5 42.1 14.6 47.5 24 47.5z" />
          </svg>
          Continue with Google
        </a>
      ) : (
        /*
         * No Google credentials means nobody can sign in. Saying so plainly is
         * better than offering a field that cannot work — the fix is for the
         * operator to add the two variables, not for the visitor to try harder.
         */
        <div className="portal-notice" data-tone="error" role="alert">
          Sign-in is not connected yet. An administrator needs to add the Google
          client ID and secret, then redeploy.
        </div>
      )}

      <p className="portal-small portal-muted" style={{ marginTop: 20 }}>
        Use the Google account your training was registered under. No access yet?{' '}
        <a href="/#contact" style={{ color: 'inherit', textDecoration: 'underline' }}>
          Request a place through the training enquiry form
        </a>
        . Accounts are activated after approval.
      </p>
    </>
  );
}

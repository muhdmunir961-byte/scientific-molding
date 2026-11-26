'use client';

/**
 * Sign-in form.
 *
 * Three paths, one screen: Google when credentials exist, a one-time code that
 * always works, and (during setup only) the admin password through the
demo endpoint.
 */

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function LoginForm({
  googleEnabled,
  demoEnabled,
}: {
  googleEnabled: boolean;
  demoEnabled: boolean;
}) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [demoPassword, setDemoPassword] = useState('');
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoError, setDemoError] = useState('');

  async function demoSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDemoBusy(true);
    setDemoError('');

    try {
      const response = await fetch('/api/portal/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: demoPassword }),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string; redirect?: string };

      if (!response.ok || !body.ok) {
        setDemoError(body.error ?? 'Sign-in failed.');
        setDemoBusy(false);
        return;
      }

      router.replace(body.redirect ?? '/portal');
      router.refresh();
    } catch {
      setDemoError('Could not reach the server.');
      setDemoBusy(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      const response = await fetch('/api/portal/auth/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string; redirect?: string };

      if (!response.ok || !body.ok) {
        setError(body.error ?? 'That code could not be used.');
        setBusy(false);
        return;
      }

      router.replace(body.redirect ?? '/portal');
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection.');
      setBusy(false);
    }
  }

  return (
    <>
      {googleEnabled ? (
        <a className="portal-button portal-button-google" href="/api/portal/auth/google" style={{ width: '100%' }}>
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.6 30.2.5 24 .5 14.6.5 6.5 5.9 2.6 13.8l7.8 6c1.9-5.6 7.1-10.3 13.6-10.3z" />
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
            <path fill="#FBBC05" d="M10.4 28.2a14.6 14.6 0 010-8.4l-7.8-6A24 24 0 000 24c0 3.9.9 7.5 2.6 10.8l7.8-6.6z" />
            <path fill="#34A853" d="M24 47.5c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2.1 1.4-4.7 2.2-7.7 2.2-6.5 0-11.7-4.7-13.6-10.2l-7.8 6C6.5 42.1 14.6 47.5 24 47.5z" />
          </svg>
          Continue with Google
        </a>
      ) : (
        <div className="portal-notice portal-small" style={{ marginBottom: 4 }}>
          Google sign-in is not connected yet. Use your access code below.
        </div>
      )}

      <div className="portal-divider" style={{ margin: '20px 0' }}>or</div>

      <form className="portal-form" onSubmit={submit}>
        <div className="portal-field">
          <label htmlFor="access-code">Access code</label>
          <input
            id="access-code"
            name="code"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder="e.g. K7MPQ2XD"
            autoComplete="one-time-code"
            spellCheck={false}
            required
            minLength={6}
          />
        </div>

        {error && <div className="portal-notice" data-tone="error" role="alert">{error}</div>}

        <button className="portal-button" type="submit" disabled={busy || code.trim().length < 6}>
          {busy ? 'Signing in…' : 'Sign in with code'}
        </button>
      </form>

      {demoEnabled && (
        <>
          <div className="portal-divider" style={{ margin: '22px 0 18px' }}>demo</div>

          {/*
           * Setup path: the admin password opens a demo member account so the
           * whole portal can be exercised without issuing a code each time.
           * Rendered only when PORTAL_DEMO_LOGIN is on.
           */}
          <form className="portal-form" onSubmit={demoSignIn}>
            <div className="portal-field">
              <label htmlFor="demo-password">Admin password</label>
              <input
                id="demo-password"
                type="password"
                value={demoPassword}
                onChange={(event) => setDemoPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </div>

            {demoError && <div className="portal-notice" data-tone="error" role="alert">{demoError}</div>}

            <button
              className="portal-button portal-button-secondary"
              type="submit"
              disabled={demoBusy || demoPassword.length === 0}
            >
              {demoBusy ? 'Signing in…' : 'Sign in as demo member'}
            </button>

            <p className="portal-small portal-muted" style={{ margin: 0 }}>
              Uses the same password as the admin panel. Remove
              <code> PORTAL_DEMO_LOGIN </code> when setup is finished.
            </p>
          </form>
        </>
      )}

      <p className="portal-small portal-muted" style={{ marginTop: 20 }}>
        No access yet? Request a place through{' '}
        <a href="/#contact" style={{ color: 'inherit', textDecoration: 'underline' }}>
          the training enquiry form
        </a>
        . Accounts are activated after approval.
      </p>
    </>
  );
}

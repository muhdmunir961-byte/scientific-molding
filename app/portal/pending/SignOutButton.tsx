'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Clears the session and returns to the login page. */
export default function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await fetch('/api/portal/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/portal/login');
      router.refresh();
    }
  }

  return (
    <button className="portal-button portal-button-secondary" type="button" onClick={signOut} disabled={busy} style={{ width: '100%' }}>
      {busy ? 'Signing out…' : 'Sign out'}
    </button>
  );
}

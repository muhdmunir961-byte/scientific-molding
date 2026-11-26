'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Remove a thread. Shown only when the viewer owns it or moderates the board. */
export default function DeleteThreadButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function remove() {
    setBusy(true);
    await fetch(`/api/portal/posts/${id}`, { method: 'DELETE' });
    router.replace('/portal/forum');
    router.refresh();
  }

  if (!confirming) {
    return (
      <button type="button" className="portal-button portal-button-ghost" onClick={() => setConfirming(true)}>
        Delete thread
      </button>
    );
  }

  return (
    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
      <span className="portal-small portal-muted">Delete permanently?</span>
      <button type="button" className="portal-button portal-button-ghost" style={{ color: '#8f2f25' }} onClick={remove} disabled={busy}>
        {busy ? 'Deleting…' : 'Yes, delete'}
      </button>
      <button type="button" className="portal-button portal-button-ghost" onClick={() => setConfirming(false)} disabled={busy}>
        Cancel
      </button>
    </span>
  );
}

'use client';

/**
 * New thread form.
 *
 * Collapsed by default: the board should read as a list of discussions first,
 * not as a composer. Opening it renders the fields and focuses the title.
 */

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { PORTAL_MODULES } from '@/lib/portal/modules';

export default function NewThreadForm({ defaultModule }: { defaultModule: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [moduleSlug, setModuleSlug] = useState(defaultModule);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      const response = await fetch('/api/portal/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, body, moduleSlug }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string; id?: string };

      if (!response.ok || !result.ok) {
        setError(result.error ?? 'The thread could not be posted.');
        setBusy(false);
        return;
      }

      setTitle('');
      setBody('');
      setOpen(false);
      setBusy(false);
      router.refresh();
      if (result.id) router.push(`/portal/forum/${result.id}`);
    } catch {
      setError('Could not reach the server. Check your connection.');
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        className="portal-button"
        onClick={() => {
          setOpen(true);
          window.setTimeout(() => titleRef.current?.focus(), 50);
        }}
      >
        Start a discussion
      </button>
    );
  }

  return (
    <form className="portal-form portal-card" onSubmit={submit}>
      <div className="portal-field">
        <label htmlFor="thread-title">Title</label>
        <input
          id="thread-title"
          ref={titleRef}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. Short shot only on cavity 3 after a mould change"
          required
          minLength={6}
          maxLength={140}
        />
      </div>

      <div className="portal-field">
        <label htmlFor="thread-module">Module (optional)</label>
        <select
          id="thread-module"
          value={moduleSlug}
          onChange={(event) => setModuleSlug(event.target.value)}
        >
          <option value="">General</option>
          {PORTAL_MODULES.map((module) => (
            <option key={module.slug} value={module.slug}>{module.title}</option>
          ))}
        </select>
      </div>

      <div className="portal-field">
        <label htmlFor="thread-body">Details</label>
        <textarea
          id="thread-body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Material, mould, machine, the settings you changed and what you measured."
          required
          minLength={10}
          maxLength={8000}
        />
      </div>

      {error && <div className="portal-notice" data-tone="error" role="alert">{error}</div>}

      <div style={{ display: 'flex', gap: 10 }}>
        <button className="portal-button" type="submit" disabled={busy}>
          {busy ? 'Posting…' : 'Post thread'}
        </button>
        <button className="portal-button portal-button-secondary" type="button" onClick={() => setOpen(false)} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}

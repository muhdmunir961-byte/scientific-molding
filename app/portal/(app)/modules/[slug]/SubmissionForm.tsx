'use client';

/**
 * Practical work submission.
 *
 * Upload then submit, in that order: the file goes to R2 first so the row that
 * the reviewer sees always points at bytes that exist. A failed upload stops
 * before anything is written to the datastore.
 */

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function SubmissionForm({ moduleSlug }: { moduleSlug: string }) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setDone(false);

    try {
      let fileUrl = '';

      if (file) {
        const upload = new FormData();
        upload.append('file', file);
        const uploadResponse = await fetch('/api/portal/upload', {
          method: 'POST',
          body: upload,
        });
        const uploaded = (await uploadResponse.json()) as { ok?: boolean; url?: string; error?: string };

        if (!uploadResponse.ok || !uploaded.ok || !uploaded.url) {
          setError(uploaded.error ?? 'The file could not be uploaded.');
          setBusy(false);
          return;
        }
        fileUrl = uploaded.url;
      }

      const form = new FormData();
      form.append('title', title);
      form.append('moduleSlug', moduleSlug);
      form.append('notes', notes);
      form.append('fileUrl', fileUrl);

      const response = await fetch('/api/portal/submissions', { method: 'POST', body: form });
      const body = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok || !body.ok) {
        setError(body.error ?? 'The submission could not be saved.');
        setBusy(false);
        return;
      }

      setTitle('');
      setNotes('');
      setFile(null);
      setDone(true);
      setBusy(false);
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection.');
      setBusy(false);
    }
  }

  return (
    <form className="portal-form portal-card" onSubmit={submit}>
      <div>
        <strong style={{ fontSize: 14 }}>Submit practical work</strong>
        <p className="portal-small portal-muted" style={{ margin: '4px 0 0' }}>
          Attach a completed job sheet or write your findings. PDF, Excel, Word,
          PowerPoint, CSV or ZIP up to 20 MB.
        </p>
      </div>

      <div className="portal-field">
        <label htmlFor="submission-title">Title</label>
        <input
          id="submission-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. M5 — cavity balance on the JST mould"
          required
          maxLength={140}
        />
      </div>

      <div className="portal-field">
        <label htmlFor="submission-file">File (optional)</label>
        <input
          id="submission-file"
          type="file"
          accept=".pdf,.xlsx,.xls,.docx,.doc,.pptx,.csv,.zip"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </div>

      <div className="portal-field">
        <label htmlFor="submission-notes">Notes</label>
        <textarea
          id="submission-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="What did you change, what did you measure, and what did the evidence show?"
          maxLength={4000}
        />
      </div>

      {error && <div className="portal-notice" data-tone="error" role="alert">{error}</div>}
      {done && <div className="portal-notice" data-tone="ok" role="status">Submitted. The trainer will review it.</div>}

      <button className="portal-button" type="submit" disabled={busy || title.trim().length < 4}>
        {busy ? 'Submitting…' : 'Send for review'}
      </button>
    </form>
  );
}

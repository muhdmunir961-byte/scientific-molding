'use client';

/**
 * Submission review queue.
 *
 * A reviewer needs the file, the member's notes and a place to write feedback
 * without leaving the row. Expanding in place keeps the queue position, which
 * matters when there are twenty job sheets to mark.
 */

import { useCallback, useEffect, useState } from 'react';
import { portalFileUrl } from '@/lib/portal/file-url';

interface Submission {
  id: string;
  user_id: string;
  module_slug: string;
  title: string;
  notes: string;
  file_url: string;
  status: string;
  score: number | null;
  feedback: string;
  created_at: string;
  author_name?: string;
  author_email?: string;
}

const FILTERS = ['all', 'submitted', 'reviewed', 'approved', 'rejected'] as const;

function tone(status: string): string {
  if (status === 'approved') return 'green';
  if (status === 'rejected') return 'red';
  if (status === 'reviewed') return 'orange';
  return 'default';
}

export default function SubmissionsManager() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState({ status: 'reviewed', score: '', feedback: '' });
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<{ tone: string; text: string } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/portal/submissions');
    const body = (await response.json()) as { ok?: boolean; submissions?: Submission[]; error?: string };
    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'Could not load submissions.' });
      return;
    }
    setSubmissions(body.submissions ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = submissions.filter((entry) => filter === 'all' || entry.status === filter);

  function expand(entry: Submission) {
    if (open === entry.id) {
      setOpen(null);
      return;
    }
    setOpen(entry.id);
    setDraft({
      status: entry.status === 'submitted' ? 'reviewed' : entry.status,
      score: entry.score === null ? '' : String(entry.score),
      feedback: entry.feedback,
    });
  }

  async function save(entry: Submission) {
    setBusy(entry.id);
    setNotice(null);

    const response = await fetch('/api/admin/portal/submissions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: entry.id,
        status: draft.status,
        score: draft.score === '' ? null : Number(draft.score),
        feedback: draft.feedback,
      }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: string };

    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'The review was not saved.' });
      setBusy('');
      return;
    }

    setNotice({ tone: 'ok', text: `${entry.title}: saved.` });
    setBusy('');
    setOpen(null);
    await load();
  }

  return (
    <>
      {notice && <p className="ap-note" data-tone={notice.tone} role="status">{notice.text}</p>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '18px 0' }}>
        {FILTERS.map((entry) => (
          <button
            key={entry}
            type="button"
            className="ap-button"
            data-variant={filter === entry ? 'primary' : undefined}
            onClick={() => setFilter(entry)}
          >
            {entry}
            {entry !== 'all' ? ` (${submissions.filter((row) => row.status === entry).length})` : ` (${submissions.length})`}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="ap-empty">Nothing in this view.</p>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {visible.map((entry) => (
            <div key={entry.id} className="admin-card">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline' }}>
                <strong style={{ fontSize: '0.875rem' }}>{entry.title}</strong>
                <span className="ap-chip" data-tone={tone(entry.status)}>{entry.status}</span>
                <span className="ap-chip">{entry.module_slug || 'general'}</span>
                <span className="admin-muted" style={{ marginLeft: 'auto', fontSize: '0.75rem' }}>
                  {entry.created_at.slice(0, 10)}
                </span>
              </div>

              <p className="admin-muted" style={{ fontSize: '0.8125rem', margin: '6px 0 0' }}>
                {entry.author_name || 'Member'}
                {entry.author_email ? ` · ${entry.author_email}` : ''}
              </p>

              {entry.notes && (
                <p style={{ fontSize: '0.8125rem', whiteSpace: 'pre-wrap', margin: '8px 0 0' }}>
                  {entry.notes}
                </p>
              )}

              <div className="ap-actions" style={{ marginTop: 10 }}>
                {portalFileUrl(entry.file_url) && (
                  /* Gated like the member's own link: this file is someone's
                     coursework, and the raw bucket URL would be a permanent
                     unauthenticated link to it. */
                  <a className="ap-button" href={portalFileUrl(entry.file_url)} target="_blank" rel="noopener noreferrer">
                    Open file
                  </a>
                )}
                <button type="button" className="ap-button" onClick={() => expand(entry)}>
                  {open === entry.id ? 'Close' : 'Review'}
                </button>
              </div>

              {open === entry.id && (
                <div className="ap-detail">
                  <div>
                    <label htmlFor={`status-${entry.id}`}>Decision</label>
                    <select
                      id={`status-${entry.id}`}
                      value={draft.status}
                      onChange={(event) => setDraft({ ...draft, status: event.target.value })}
                    >
                      <option value="reviewed">Reviewed</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Needs rework</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor={`score-${entry.id}`}>Score (0–100)</label>
                    <input
                      id={`score-${entry.id}`}
                      type="number"
                      min={0}
                      max={100}
                      value={draft.score}
                      onChange={(event) => setDraft({ ...draft, score: event.target.value })}
                    />
                  </div>

                  <div className="ap-full">
                    <label htmlFor={`feedback-${entry.id}`}>Feedback to the member</label>
                    <textarea
                      id={`feedback-${entry.id}`}
                      value={draft.feedback}
                      onChange={(event) => setDraft({ ...draft, feedback: event.target.value })}
                      placeholder="What was correct, what was missing, and what to try next."
                    />
                  </div>

                  <div className="ap-full">
                    <button
                      type="button"
                      className="ap-button"
                      data-variant="primary"
                      disabled={busy === entry.id}
                      onClick={() => void save(entry)}
                    >
                      {busy === entry.id ? 'Saving…' : 'Save review'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

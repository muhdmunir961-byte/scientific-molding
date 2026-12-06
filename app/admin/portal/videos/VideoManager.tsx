'use client';

/**
 * Lesson video manager.
 *
 * One row per lesson, grouped by module, with a single input for a YouTube link
 * or id. Saving commits `content/portal/videos.json` through the same GitHub
 * path the content editor uses, so attaching a video triggers a redeploy rather
 * than requiring a code change.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { PORTAL_MODULES } from '@/lib/portal/modules';

interface LessonRow {
  key: string;
  moduleSlug: string;
  moduleTitle: string;
  lessonSlug: string;
  lessonTitle: string;
  minutes: number;
}

export default function VideoManager({
  lessons,
}: {
  lessons: LessonRow[];
}) {
  const [videos, setVideos] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<{ tone: string; text: string } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/portal/videos');
    const body = (await response.json()) as { ok?: boolean; videos?: Record<string, string>; error?: string };
    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'Could not load videos.' });
      return;
    }
    setVideos(body.videos ?? {});
    setDraft(body.videos ?? {});
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const grouped = useMemo(() => {
    const map = new Map<string, LessonRow[]>();
    for (const row of lessons) {
      const list = map.get(row.moduleSlug) ?? [];
      list.push(row);
      map.set(row.moduleSlug, list);
    }
    return map;
  }, [lessons]);

  async function save(row: LessonRow) {
    setBusy(row.key);
    setNotice(null);

    const response = await fetch('/api/admin/portal/videos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: row.key, url: draft[row.key] ?? '' }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: string; message?: string; videoId?: string | null };

    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'The video was not saved.' });
      setBusy('');
      return;
    }

    setNotice({ tone: 'ok', text: body.message ?? 'Saved.' });
    setBusy('');
    await load();
  }

  const attached = Object.keys(videos).length;

  return (
    <>
      {notice && <p className="ap-note" data-tone={notice.tone} role="status">{notice.text}</p>}

      <p className="ap-note" style={{ marginTop: 16 }}>
        {attached} of {lessons.length} lessons have a video. A lesson without one still
        shows its written content; the video is additional, never the only path.
      </p>

      {PORTAL_MODULES.map((module) => {
        const rows = grouped.get(module.slug);
        if (!rows || rows.length === 0) return null;

        return (
          <section key={module.slug} className="admin-card" style={{ marginBottom: 14 }}>
            <h2 className="admin-card-title" style={{ marginBottom: 4 }}>{module.title}</h2>
            <p className="admin-card-desc" style={{ marginBottom: 14 }}>
              {rows.length} lessons · {module.days} days
            </p>

            <div style={{ display: 'grid', gap: 10 }}>
              {rows.map((row) => {
                const current = videos[row.key] ?? '';
                const value = draft[row.key] ?? '';
                const dirty = value !== current;

                return (
                  <div
                    key={row.key}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 260px) auto',
                      gap: 10,
                      alignItems: 'center',
                      padding: '9px 0',
                      borderTop: '1px solid var(--ds-neutral-100)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.8125rem', fontWeight: 600 }}>{row.lessonTitle}</div>
                      <div className="admin-muted" style={{ fontSize: '0.6875rem' }}>
                        {row.minutes} min · {row.key}
                        {current ? ' · video attached' : ''}
                      </div>
                    </div>

                    <input
                      className="admin-input"
                      value={value}
                      placeholder="https://youtu.be/… or video id"
                      onChange={(event) => setDraft({ ...draft, [row.key]: event.target.value })}
                      style={{ fontSize: '0.75rem' }}
                    />

                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="ap-button"
                        data-variant="primary"
                        disabled={!dirty || busy === row.key}
                        onClick={() => void save(row)}
                      >
                        {busy === row.key ? 'Saving…' : 'Save'}
                      </button>
                      {current && (
                        <button
                          type="button"
                          className="ap-button"
                          disabled={busy === row.key}
                          onClick={() => {
                            setDraft({ ...draft, [row.key]: '' });
                            void save({ ...row, key: row.key });
                          }}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}

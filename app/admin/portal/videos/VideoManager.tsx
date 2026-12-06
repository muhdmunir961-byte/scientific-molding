'use client';

/**
 * Lesson video manager — attach a video and frame it.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THERE IS A FRAME AND NOT JUST A LINK
 *
 *  A course assembled from mixed sources shows its seams in the player box. A
 *  4:3 screen recording letterboxes inside a 16:9 frame, a vertical phone clip
 *  pillarboxes with black bars either side, and the result is that some lessons
 *  look "small" next to others — the complaint in the brief.
 *
 *  YouTube does not let an embed crop. It does let an embed set `start` and
 *  `end`. So the frame is built from the two things that are actually
 *  controllable:
 *
 *    1. **The shape of the frame**, chosen per lesson, so a vertical clip plays
 *       tall and full-height instead of shrunken and centred.
 *    2. **The focal point**, dragged on the thumbnail. It becomes the frame's
 *       `object-position`, so the interesting third of a wide shot is what
 *       fills a narrow frame. That is the manual crop.
 *
 *  `start`/`end` trim the dead head and tail, which is the other half of "make
 *  it look like the others": the clip begins on the content.
 *
 *  ── Why the preview is the real thumbnail ─────────────────────────────
 *  A crop you cannot see is a guess. The preview renders YouTube's own poster
 *  frame inside the exact aspect the lesson page will use, with the same
 *  `object-fit`/`object-position`, so what the trainer drags is what a member
 *  sees. No second implementation to drift.
 * ════════════════════════════════════════════════════════════════════════
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { PORTAL_MODULES } from '@/lib/portal/modules';
import { EMPTY_VIDEO, type LessonVideo, type VideoShape } from '@/lib/portal/video-frame';

interface LessonRow {
  key: string;
  moduleSlug: string;
  moduleTitle: string;
  lessonSlug: string;
  lessonTitle: string;
  minutes: number;
}

/** The frame shapes offered, with the ratio each one plays at. */
const SHAPES: { value: VideoShape; label: string; hint: string }[] = [
  { value: '16:9', label: 'Widescreen', hint: 'Normal lessons and slides' },
  { value: '4:3', label: 'Classic', hint: 'Older cameras and screen recordings' },
  { value: '1:1', label: 'Square', hint: 'Clip-style or mixed material' },
  { value: '9:16', label: 'Vertical', hint: 'Phone footage and reels' },
];

const EMPTY_FRAME: LessonVideo = { ...EMPTY_VIDEO };

/**
 * YouTube poster frame for an id.
 *
 * `maxresdefault` is 1280×720 but only exists for videos uploaded at 720p or
 * above; older uploads 404 it. `hqdefault` (480×360) always exists, so the
 * <img> falls back to it on error rather than leaving a blank frame.
 * @param {string} id
 * @param {'max'|'sd'} quality
 * @returns {string}
 */
function posterUrl(id: string, quality: 'max' | 'sd' = 'max'): string {
  return `https://i.ytimg.com/vi/${id}/${quality === 'max' ? 'maxresdefault' : 'hqdefault'}.jpg`;
}

/** "1:42" → 102, "102" → 102, "1:02:03" → 3723. */
function parseTime(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) return 0;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const parts = trimmed.split(':').map((p) => Number(p));
  if (parts.some((p) => !Number.isFinite(p))) return 0;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

/** 102 → "1:42". */
function formatTime(seconds: number): string {
  if (!seconds) return '';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function VideoManager({ lessons }: { lessons: LessonRow[] }) {
  const [videos, setVideos] = useState<Record<string, LessonVideo>>({});
  const [draft, setDraft] = useState<Record<string, { url: string } & LessonVideo>>({});
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState('');
  const [notice, setNotice] = useState<{ tone: string; text: string } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/portal/videos');
    const body = (await response.json()) as {
      ok?: boolean;
      videos?: Record<string, LessonVideo>;
      error?: string;
    };
    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'Could not load videos.' });
      return;
    }
    const loaded = body.videos ?? {};
    setVideos(loaded);
    setDraft(
      Object.fromEntries(
        Object.entries(loaded).map(([key, value]) => [key, { url: value.id, ...value }]),
      ),
    );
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

  const attached = Object.values(videos).filter((entry) => entry.id).length;

  function current(row: LessonRow) {
    return draft[row.key] ?? { url: videos[row.key]?.id ?? '', ...(videos[row.key] ?? EMPTY_FRAME) };
  }

  function patch(row: LessonRow, next: Partial<{ url: string } & LessonVideo>) {
    const base = current(row);
    setDraft({ ...draft, [row.key]: { ...base, ...next } });
  }

  async function save(row: LessonRow) {
    const value = current(row);
    setBusy(row.key);
    setNotice(null);

    const response = await fetch('/api/admin/portal/videos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: row.key, url: value.url, frame: value }),
    });
    const body = (await response.json()) as {
      ok?: boolean;
      error?: string;
      message?: string;
      video?: LessonVideo | null;
    };

    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'The video was not saved.' });
      setBusy('');
      return;
    }

    setNotice({ tone: 'ok', text: body.message ?? 'Saved.' });
    setBusy('');
    await load();
  }

  return (
    <>
      {notice && (
        <p className="ap-note" data-tone={notice.tone} role="status">
          {notice.text}
        </p>
      )}

      <p className="ap-note" style={{ marginTop: 16 }}>
        {attached} of {lessons.length} lessons have a video. Drag on the preview to set the
        crop — the frame and focus are what a member sees.
      </p>

      {PORTAL_MODULES.map((module) => {
        const rows = grouped.get(module.slug);
        if (!rows || rows.length === 0) return null;

        return (
          <section key={module.slug} className="admin-card" style={{ marginBottom: 14 }}>
            <h2 className="admin-card-title" style={{ marginBottom: 4 }}>
              {module.title}
            </h2>
            <p className="admin-card-desc" style={{ marginBottom: 14 }}>
              {rows.length} lessons · {module.days} days
            </p>

            <div style={{ display: 'grid', gap: 8 }}>
              {rows.map((row) => {
                const value = current(row);
                const saved = videos[row.key];
                const dirty =
                  value.url !== (saved?.id ?? '') ||
                  value.shape !== (saved?.shape ?? EMPTY_FRAME.shape) ||
                  value.start !== (saved?.start ?? 0) ||
                  value.end !== (saved?.end ?? 0) ||
                  value.focusX !== (saved?.focusX ?? 50) ||
                  value.focusY !== (saved?.focusY ?? 50);
                const hasVideo = Boolean(saved?.id);
                const expanded = open === row.key;

                return (
                  <div
                    key={row.key}
                    style={{
                      borderTop: '1px solid var(--ds-neutral-100)',
                      padding: '10px 0',
                    }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'auto minmax(0, 1fr) auto',
                        gap: 10,
                        alignItems: 'center',
                      }}
                    >
                      <button
                        type="button"
                        className="ap-button"
                        aria-expanded={expanded}
                        onClick={() => setOpen(expanded ? '' : row.key)}
                        title={expanded ? 'Close' : 'Frame this video'}
                      >
                        {expanded ? '−' : '+'}
                      </button>

                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 600 }}>
                          {row.lessonTitle}
                        </div>
                        <div className="admin-muted" style={{ fontSize: '0.6875rem' }}>
                          {row.minutes} min · {row.key}
                          {hasVideo ? ` · ${saved?.shape ?? '16:9'}` : ' · no video'}
                        </div>
                      </div>

                      <input
                        className="admin-input"
                        value={value.url}
                        placeholder="youtube.com/watch?v=… or id"
                        onChange={(event) => patch(row, { url: event.target.value })}
                        style={{ fontSize: '0.75rem', maxWidth: 280 }}
                      />
                    </div>

                    {expanded && (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'minmax(0, 320px) minmax(0, 1fr)',
                          gap: 16,
                          marginTop: 12,
                          alignItems: 'start',
                        }}
                      >
                        <FramePreview
                          id={saved?.id ?? ''}
                          frame={value}
                          onFocus={(focusX, focusY) => patch(row, { focusX, focusY })}
                        />

                        <div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {SHAPES.map((shape) => (
                              <button
                                key={shape.value}
                                type="button"
                                className="ap-button"
                                data-variant={value.shape === shape.value ? 'primary' : undefined}
                                title={shape.hint}
                                onClick={() => patch(row, { shape: shape.value })}
                              >
                                {shape.label}
                              </button>
                            ))}
                          </div>

                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: 8,
                              marginTop: 10,
                            }}
                          >
                            <label style={{ fontSize: '0.6875rem' }}>
                              Start at
                              <input
                                className="admin-input"
                                defaultValue={formatTime(value.start)}
                                placeholder="0:00"
                                onBlur={(event) =>
                                  patch(row, { start: parseTime(event.target.value) })
                                }
                                style={{ fontSize: '0.75rem' }}
                              />
                            </label>
                            <label style={{ fontSize: '0.6875rem' }}>
                              End at
                              <input
                                className="admin-input"
                                defaultValue={formatTime(value.end)}
                                placeholder="to the end"
                                onBlur={(event) =>
                                  patch(row, { end: parseTime(event.target.value) })
                                }
                                style={{ fontSize: '0.75rem' }}
                              />
                            </label>
                          </div>

                          <p className="admin-muted" style={{ fontSize: '0.6875rem', marginTop: 8 }}>
                            Focus {Math.round(value.focusX)}% / {Math.round(value.focusY)}% — drag
                            the preview to move it.
                          </p>

                          <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                            <button
                              type="button"
                              className="ap-button"
                              data-variant="primary"
                              disabled={!dirty || busy === row.key}
                              onClick={() => void save(row)}
                            >
                              {busy === row.key ? 'Saving…' : 'Save'}
                            </button>
                            <button
                              type="button"
                              className="ap-button"
                              disabled={!hasVideo}
                              onClick={() => patch(row, { focusX: 50, focusY: 50 })}
                            >
                              Centre
                            </button>
                            <button
                              type="button"
                              className="ap-button"
                              disabled={!hasVideo || busy === row.key}
                              onClick={() => {
                                patch(row, { url: '' });
                                void save({ ...row });
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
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

/**
 * Live preview of the frame a lesson will get.
 *
 * Renders YouTube's poster in the chosen shape with the same `object-fit` and
 * `object-position` the lesson page uses, and lets the trainer drag the focal
 * point. The pointer maths is on the box, so a drag at 20% across the frame
 * means "put the subject a fifth of the way in", which is what
 * `object-position: 20%` does.
 */
function FramePreview({
  id,
  frame,
  onFocus,
}: {
  id: string;
  frame: LessonVideo;
  onFocus: (x: number, y: number) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [quality, setQuality] = useState<'max' | 'sd'>('max');

  const ratio =
    frame.shape === '16:9' ? 16 / 9 : frame.shape === '4:3' ? 4 / 3 : frame.shape === '1:1' ? 1 : 9 / 16;

  const move = (clientX: number, clientY: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const x = Math.min(100, Math.max(0, ((clientX - box.left) / box.width) * 100));
    const y = Math.min(100, Math.max(0, ((clientY - box.top) / box.height) * 100));
    onFocus(Math.round(x), Math.round(y));
  };

  return (
    <div>
      <div
        ref={ref}
        role="presentation"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          move(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (event.buttons === 1) move(event.clientX, event.clientY);
        }}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: `${ratio}`,
          maxHeight: 260,
          marginInline: 'auto',
          borderRadius: 10,
          overflow: 'hidden',
          background: '#1c1917',
          cursor: 'crosshair',
        }}
      >
        {id ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={posterUrl(id, quality)}
            alt=""
            onError={() => setQuality('sd')}
            draggable={false}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: `${frame.focusX}% ${frame.focusY}%`,
            }}
          />
        ) : (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              placeItems: 'center',
              color: 'rgba(255,255,255,0.55)',
              fontSize: '0.75rem',
            }}
          >
            Paste a link to preview
          </div>
        )}

        {id && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: `${frame.focusX}%`,
              top: `${frame.focusY}%`,
              width: 12,
              height: 12,
              marginLeft: -6,
              marginTop: -6,
              borderRadius: '50%',
              border: '2px solid #fff',
              boxShadow: '0 0 0 1px rgba(0,0,0,0.5)',
              pointerEvents: 'none',
            }}
          />
        )}
      </div>

      <p className="admin-muted" style={{ fontSize: '0.625rem', marginTop: 6 }}>
        {frame.shape} · start {frame.start || 0}s{frame.end ? ` → ${frame.end}s` : ''}
      </p>
    </div>
  );
}

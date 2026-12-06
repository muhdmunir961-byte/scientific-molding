/**
 * GET  /api/admin/portal/videos — every lesson's video and its frame.
 * POST /api/admin/portal/videos — attach, frame, or clear one lesson's video.
 *
 * The body is `{ key: '<module>/<lesson>', url: string, frame: LessonVideo }`.
 * An empty `url` removes the video. A key that is not in the authored curriculum
 * is rejected, so a typo cannot create an entry no page will ever read.
 */

import { NextResponse } from 'next/server';

import { requireSession } from '@/lib/admin/guard';
import { findLesson } from '@/lib/portal/curriculum';
import {
  EMPTY_VIDEO,
  parseYouTubeId,
  readVideos,
  saveVideos,
  type LessonVideo,
  type VideoShape,
} from '@/lib/portal/videos';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  return NextResponse.json({ ok: true, videos: await readVideos() });
}

/** Coerce whatever the panel sent into a stored frame. */
function toFrame(raw: unknown): LessonVideo {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_VIDEO };
  const source = raw as Record<string, unknown>;
  const num = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  const shape = source.shape;
  const isShape = shape === '16:9' || shape === '4:3' || shape === '1:1' || shape === '9:16';

  return {
    id: '',
    shape: (isShape ? shape : '16:9') as VideoShape,
    start: Math.max(0, num(source.start, 0)),
    end: Math.max(0, num(source.end, 0)),
    focusX: Math.min(100, Math.max(0, num(source.focusX, 50))),
    focusY: Math.min(100, Math.max(0, num(source.focusY, 50))),
  };
}

export async function POST(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const key = typeof body.key === 'string' ? body.key : '';
  const url = typeof body.url === 'string' ? body.url : '';

  const [moduleSlug, lessonSlug] = key.split('/');
  if (!moduleSlug || !lessonSlug || !findLesson(moduleSlug, lessonSlug)) {
    return NextResponse.json({ ok: false, error: 'Unknown lesson.' }, { status: 404 });
  }

  const videos = await readVideos();
  const frame = toFrame(body.frame);

  if (url.trim() === '') {
    delete videos[key];
  } else {
    const id = parseYouTubeId(url);
    if (!id) {
      return NextResponse.json(
        { ok: false, error: 'That does not look like a YouTube link or video id.' },
        { status: 400 },
      );
    }
    videos[key] = { ...frame, id };
  }

  try {
    const result = await saveVideos(videos);
    return NextResponse.json({ ok: true, ...result, video: videos[key] ?? null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The change was not saved.';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}

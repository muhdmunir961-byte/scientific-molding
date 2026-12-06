/**
 * GET  /api/admin/portal/videos — current lesson → video map.
 * POST /api/admin/portal/videos — attach or clear a lesson video.
 *
 * The body is `{ key: '<module>/<lesson>', url: 'https://youtu.be/…' }`. An empty
 * url clears the video. A key that does not exist in the curriculum is rejected,
 * so a typo cannot create an orphan entry nobody will ever see.
 */

import { NextResponse } from 'next/server';

import { requireSession } from '@/lib/admin/guard';
import { parseYouTubeId, readVideos, saveVideos } from '@/lib/admin/lesson-videos';
import { findLesson } from '@/lib/portal/curriculum';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  return NextResponse.json({ ok: true, videos: await readVideos() });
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
    videos[key] = id;
  }

  try {
    const result = await saveVideos(videos);
    return NextResponse.json({ ok: true, ...result, videoId: videos[key] ?? null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The change was not saved.';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}

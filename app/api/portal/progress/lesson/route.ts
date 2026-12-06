/**
 * POST /api/portal/progress/lesson — mark a lesson complete.
 *
 * The lesson slug is checked against the authored curriculum, so a request
 * cannot create progress for a lesson that does not exist (or for another
 * module's lesson by guessing a key).
 */

import { NextResponse } from 'next/server';

import { findLesson } from '@/lib/portal/curriculum';
import { requireActiveMember } from '@/lib/portal/guard';
import { recordLessonComplete } from '@/lib/portal/progress';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const guard = await requireActiveMember();
  if (guard.response) return guard.response;

  let moduleSlug = '';
  let lessonSlug = '';

  try {
    const body = (await request.json()) as { moduleSlug?: unknown; lessonSlug?: unknown };
    moduleSlug = typeof body.moduleSlug === 'string' ? body.moduleSlug : '';
    lessonSlug = typeof body.lessonSlug === 'string' ? body.lessonSlug : '';
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  if (!findLesson(moduleSlug, lessonSlug)) {
    return NextResponse.json({ ok: false, error: 'Unknown lesson.' }, { status: 404 });
  }

  await recordLessonComplete(guard.access.user.id, `${moduleSlug}/${lessonSlug}`);
  return NextResponse.json({ ok: true });
}

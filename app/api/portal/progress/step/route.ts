/**
 * POST /api/portal/progress/step — confirm one SOP step.
 *
 * ── Why the step index is validated against the curriculum ──────────────
 * The body carries a number, and a number is the easiest thing to forge. If the
 * route stored whatever it was given, a member could confirm step 99 of a
 * six-step study and the progress line would read 6/6 against a bigger total —
 * or worse, a later lesson's index. So the index is checked against the study's
 * own step count before anything is written, exactly as the lesson route checks
 * the lesson slug before recording completion.
 */

import { NextResponse } from 'next/server';

import { findLesson } from '@/lib/portal/curriculum';
import { requireActiveMember } from '@/lib/portal/guard';
import { recordSopStep } from '@/lib/portal/progress';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const guard = await requireActiveMember();
  if (guard.response) return guard.response;

  let moduleSlug = '';
  let lessonSlug = '';
  let step = -1;

  try {
    const body = (await request.json()) as {
      moduleSlug?: unknown;
      lessonSlug?: unknown;
      step?: unknown;
    };
    moduleSlug = typeof body.moduleSlug === 'string' ? body.moduleSlug : '';
    lessonSlug = typeof body.lessonSlug === 'string' ? body.lessonSlug : '';
    step = typeof body.step === 'number' ? body.step : -1;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const found = findLesson(moduleSlug, lessonSlug);
  if (!found) {
    return NextResponse.json({ ok: false, error: 'Unknown lesson.' }, { status: 404 });
  }

  /* A lesson without a study has no procedure, so it has no steps to confirm. */
  const stepCount = found.lesson.studies[0]?.steps.length ?? 0;
  if (!Number.isInteger(step) || step < 0 || step >= stepCount) {
    return NextResponse.json({ ok: false, error: 'Unknown step.' }, { status: 400 });
  }

  await recordSopStep(guard.access.user.id, `${moduleSlug}/${lessonSlug}/${step}`);
  return NextResponse.json({ ok: true });
}

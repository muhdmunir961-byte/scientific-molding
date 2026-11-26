/**
 * GET   /api/admin/portal/submissions — the review queue.
 * PATCH /api/admin/portal/submissions — record a decision and feedback.
 */

import { NextResponse } from 'next/server';

import { requireSession } from '@/lib/admin/guard';
import { listAllSubmissions, reviewSubmission } from '@/lib/portal/content';
import { audit } from '@/lib/portal/users';

export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  const status = new URL(request.url).searchParams.get('status') ?? undefined;
  return NextResponse.json({ ok: true, submissions: await listAllSubmissions(status) });
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id : '';
  const status = body.status;

  if (!id) return NextResponse.json({ ok: false, error: 'Submission id is required.' }, { status: 400 });
  if (status !== 'reviewed' && status !== 'approved' && status !== 'rejected') {
    return NextResponse.json({ ok: false, error: 'Choose reviewed, approved or rejected.' }, { status: 400 });
  }

  const score =
    body.score === null || body.score === undefined || body.score === ''
      ? null
      : Number(body.score);

  if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) {
    return NextResponse.json({ ok: false, error: 'Score must be between 0 and 100.' }, { status: 400 });
  }

  await reviewSubmission({
    id,
    status,
    score,
    feedback: typeof body.feedback === 'string' ? body.feedback.slice(0, 2000) : '',
    reviewer: 'admin',
  });

  await audit('admin', 'submission.review', `${id} ${status}`);
  return NextResponse.json({ ok: true });
}

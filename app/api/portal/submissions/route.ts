/**
 * POST /api/portal/submissions — submit practical work.
 *
 * The file is optional: some job sheets are completed on paper and only the
 * note is relevant. A submission with neither a file nor a note is refused,
 * because it would be an empty row in the review queue.
 */

import { NextResponse } from 'next/server';

import { requireActiveMember } from '@/lib/portal/guard';
import { createSubmission, listSubmissionsForUser } from '@/lib/portal/content';
import { notifyTrainerOfSubmission } from '@/lib/portal/notify';
import { audit } from '@/lib/portal/users';

export const runtime = 'nodejs';

/**
 * GET /api/portal/submissions?moduleSlug=… — the member's own submissions.
 *
 * The jobsheet tab asks whether this lesson's sheet has already been sent, so it
 * can say so instead of offering the button again.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const guard = await requireActiveMember();
  if (guard.response) return guard.response;

  const moduleSlug = new URL(request.url).searchParams.get('moduleSlug') ?? '';
  const rows = await listSubmissionsForUser(guard.access.user.id);
  const mine = moduleSlug ? rows.filter((row) => row.module_slug === moduleSlug) : rows;

  return NextResponse.json({
    ok: true,
    submissions: mine.map((row) => ({
      id: row.id,
      title: row.title,
      status: row.status,
      createdAt: row.created_at,
    })),
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  const guard = await requireActiveMember();
  if (guard.response) return guard.response;

  /*
   * JSON as well as a form.
   *
   * The jobsheet sends what the member typed into it — the readings they took
   * and the conclusion they wrote — as a note, with no file. Making that come
   * from the browser as multipart would mean building a FormData out of text
   * the server then parses back; the JSON path says what it means.
   */
  if ((request.headers.get('content-type') ?? '').includes('application/json')) {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, error: 'Invalid submission.' }, { status: 400 });
    }

    const title = String(body.title ?? '').trim().slice(0, 140);
    const moduleSlug = String(body.moduleSlug ?? '').trim();
    const notes = String(body.notes ?? '').trim().slice(0, 4000);

    if (title.length < 4) {
      return NextResponse.json({ ok: false, error: 'Give the submission a title.' }, { status: 400 });
    }
    if (notes.length < 10) {
      return NextResponse.json(
        { ok: false, error: 'There is nothing to send yet — fill the sheet in first.' },
        { status: 400 },
      );
    }

    const fileUrl = String(body.fileUrl ?? '').trim();

    const id = await createSubmission({
      userId: guard.access.user.id,
      moduleSlug,
      title,
      notes,
      fileUrl,
    });

    await audit(guard.access.user.id, 'submission.create', id);

    /* After the row is written, never before: the queue is the record, the email
       is a nudge about it. */
    await notifyTrainerOfSubmission({
      memberName: guard.access.user.name || guard.access.user.email,
      memberEmail: guard.access.user.email,
      title,
      moduleSlug,
      notes,
      hasFile: fileUrl.length > 0,
      submissionId: id,
    });

    return NextResponse.json({ ok: true, id });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid submission.' }, { status: 400 });
  }

  const title = String(form.get('title') ?? '').trim();
  const moduleSlug = String(form.get('moduleSlug') ?? '').trim();
  const notes = String(form.get('notes') ?? '').trim();
  const fileUrl = String(form.get('fileUrl') ?? '').trim();

  if (title.length < 4 || title.length > 140) {
    return NextResponse.json(
      { ok: false, error: 'Give the submission a title between 4 and 140 characters.' },
      { status: 400 },
    );
  }
  if (!fileUrl && notes.length < 10) {
    return NextResponse.json(
      { ok: false, error: 'Attach a file or write at least 10 characters of notes.' },
      { status: 400 },
    );
  }
  if (notes.length > 4000) {
    return NextResponse.json({ ok: false, error: 'Keep notes under 4000 characters.' }, { status: 400 });
  }

  const id = await createSubmission({
    userId: guard.access.user.id,
    moduleSlug: moduleSlug.slice(0, 80),
    title,
    notes,
    fileUrl: fileUrl.slice(0, 500),
  });

  await audit(guard.access.user.email, 'submission.create', title);
  return NextResponse.json({ ok: true, id });
}

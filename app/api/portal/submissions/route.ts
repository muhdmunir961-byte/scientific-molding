/**
 * POST /api/portal/submissions — submit practical work.
 *
 * The file is optional: some job sheets are completed on paper and only the
 * note is relevant. A submission with neither a file nor a note is refused,
 * because it would be an empty row in the review queue.
 */

import { NextResponse } from 'next/server';

import { requireActiveMember } from '@/lib/portal/guard';
import { createSubmission } from '@/lib/portal/content';
import { audit } from '@/lib/portal/users';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const guard = await requireActiveMember();
  if (guard.response) return guard.response;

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

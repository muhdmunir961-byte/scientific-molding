/**
 * POST /api/portal/upload — store one document for a member submission.
 *
 * Members may attach a completed job sheet. The same allow-list and size cap as
 * the admin upload apply; the scope is the only difference, so member files are
 * kept in their own R2 prefix and cannot overwrite library material.
 */

import { NextResponse } from 'next/server';

import { requireActiveMember } from '@/lib/portal/guard';
import { storePortalFile, UploadError } from '@/lib/portal/upload';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const guard = await requireActiveMember();
  if (guard.response) return guard.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid upload.' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: 'Choose a file to upload.' }, { status: 400 });
  }

  try {
    const stored = await storePortalFile(file, 'submissions', file.name.replace(/\.[^.]+$/, ''));
    return NextResponse.json({ ok: true, ...stored });
  } catch (error) {
    if (error instanceof UploadError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    throw error;
  }
}

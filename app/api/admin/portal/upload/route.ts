/**
 * POST /api/admin/portal/upload — store a library file (PDF, Excel, Word…).
 *
 * A separate route from `/api/admin/images` because that one is an image
 * pipeline: it validates image magic bytes and re-encodes with sharp. A PDF
 * would fail every one of those checks, and loosening them would weaken the
 * image path. Different file classes deserve different gates.
 */

import { NextResponse } from 'next/server';

import { requireSession } from '@/lib/admin/guard';
import { storePortalFile, UploadError } from '@/lib/portal/upload';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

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
    const stored = await storePortalFile(file, 'docs', file.name.replace(/\.[^.]+$/, ''));
    return NextResponse.json({ ok: true, ...stored });
  } catch (error) {
    if (error instanceof UploadError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    console.error('[portal] admin upload failed:', error);
    return NextResponse.json({ ok: false, error: 'The file could not be stored.' }, { status: 502 });
  }
}

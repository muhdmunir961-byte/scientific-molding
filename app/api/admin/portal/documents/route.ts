/**
 * GET    /api/admin/portal/documents — every document, drafts included.
 * POST   /api/admin/portal/documents — create one.
 * PATCH  /api/admin/portal/documents — edit one.
 * DELETE /api/admin/portal/documents?id=… — remove one.
 */

import { NextResponse } from 'next/server';

import { requireSession } from '@/lib/admin/guard';
import {
  createDocument,
  deleteDocument,
  DOCUMENT_KINDS,
  listDocuments,
  updateDocument,
  type DocumentKind,
} from '@/lib/portal/content';
import { audit } from '@/lib/portal/users';

export const runtime = 'nodejs';

function readKind(value: unknown): DocumentKind | null {
  return typeof value === 'string' && (DOCUMENT_KINDS as readonly string[]).includes(value)
    ? (value as DocumentKind)
    : null;
}

export async function GET(): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  const documents = await listDocuments({ includeDrafts: true });
  return NextResponse.json({ ok: true, documents });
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

  const kind = readKind(body.kind);
  const title = typeof body.title === 'string' ? body.title.trim() : '';

  if (!kind) return NextResponse.json({ ok: false, error: 'Choose a document type.' }, { status: 400 });
  if (title.length < 3 || title.length > 160) {
    return NextResponse.json({ ok: false, error: 'The title must be 3–160 characters.' }, { status: 400 });
  }

  const id = await createDocument({
    kind,
    title,
    moduleSlug: typeof body.moduleSlug === 'string' ? body.moduleSlug.slice(0, 80) : '',
    description: typeof body.description === 'string' ? body.description.slice(0, 600) : '',
    fileUrl: typeof body.fileUrl === 'string' ? body.fileUrl.slice(0, 500) : '',
    fileType: typeof body.fileType === 'string' ? body.fileType.slice(0, 10) : '',
    version: typeof body.version === 'string' ? body.version.slice(0, 20) : '1.0',
    published: body.published !== false,
    sort: typeof body.sort === 'number' ? body.sort : 0,
  });

  await audit('admin', 'document.create', title);
  return NextResponse.json({ ok: true, id });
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
  if (!id) return NextResponse.json({ ok: false, error: 'Document id is required.' }, { status: 400 });

  let kind: DocumentKind | undefined;
  if (body.kind !== undefined) {
    const parsed = readKind(body.kind);
    if (!parsed) {
      return NextResponse.json({ ok: false, error: 'Unknown document type.' }, { status: 400 });
    }
    kind = parsed;
  }

  await updateDocument(id, {
    kind,
    module_slug: typeof body.moduleSlug === 'string' ? body.moduleSlug : undefined,
    title: typeof body.title === 'string' ? body.title.slice(0, 160) : undefined,
    description: typeof body.description === 'string' ? body.description.slice(0, 600) : undefined,
    file_url: typeof body.fileUrl === 'string' ? body.fileUrl.slice(0, 500) : undefined,
    file_type: typeof body.fileType === 'string' ? body.fileType.slice(0, 10) : undefined,
    version: typeof body.version === 'string' ? body.version.slice(0, 20) : undefined,
    published: typeof body.published === 'boolean' ? (body.published ? 1 : 0) : undefined,
    sort: typeof body.sort === 'number' ? body.sort : undefined,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!id) return NextResponse.json({ ok: false, error: 'Document id is required.' }, { status: 400 });

  await deleteDocument(id);
  await audit('admin', 'document.delete', id);
  return NextResponse.json({ ok: true });
}

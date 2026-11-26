/**
 * GET    /api/admin/portal/jobs — every listing, closed included.
 * POST   /api/admin/portal/jobs — create.
 * PATCH  /api/admin/portal/jobs — edit or close.
 * DELETE /api/admin/portal/jobs?id=… — remove.
 */

import { NextResponse } from 'next/server';

import { requireSession } from '@/lib/admin/guard';
import { createJob, deleteJob, listJobs, updateJob } from '@/lib/portal/content';
import { audit } from '@/lib/portal/users';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  return NextResponse.json({ ok: true, jobs: await listJobs(true) });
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

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (title.length < 3 || title.length > 140) {
    return NextResponse.json({ ok: false, error: 'The job title must be 3–140 characters.' }, { status: 400 });
  }

  const text = (value: unknown, max: number): string =>
    typeof value === 'string' ? value.trim().slice(0, max) : '';

  const id = await createJob({
    title,
    company: text(body.company, 120),
    location: text(body.location, 120),
    employment_type: text(body.employmentType, 40) || 'Full-time',
    description: text(body.description, 4000),
    apply_url: text(body.applyUrl, 500),
    contact_email: text(body.contactEmail, 200),
    module_slug: text(body.moduleSlug, 80),
    status: body.status === 'closed' ? 'closed' : 'open',
    closes_at: text(body.closesAt, 10) || null,
  });

  await audit('admin', 'job.create', title);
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
  if (!id) return NextResponse.json({ ok: false, error: 'Job id is required.' }, { status: 400 });

  const text = (value: unknown, max: number): string | undefined =>
    typeof value === 'string' ? value.trim().slice(0, max) : undefined;

  await updateJob(id, {
    title: text(body.title, 140),
    company: text(body.company, 120),
    location: text(body.location, 120),
    employment_type: text(body.employmentType, 40),
    description: text(body.description, 4000),
    apply_url: text(body.applyUrl, 500),
    contact_email: text(body.contactEmail, 200),
    module_slug: text(body.moduleSlug, 80),
    status: body.status === 'closed' ? 'closed' : body.status === 'open' ? 'open' : undefined,
    closes_at: text(body.closesAt, 10) ?? undefined,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!id) return NextResponse.json({ ok: false, error: 'Job id is required.' }, { status: 400 });

  await deleteJob(id);
  await audit('admin', 'job.delete', id);
  return NextResponse.json({ ok: true });
}

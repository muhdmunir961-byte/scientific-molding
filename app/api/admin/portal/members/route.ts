/**
 * GET    /api/admin/portal/members — every portal member.
 * PATCH  /api/admin/portal/members — approve, reject, suspend, set role or dates.
 * POST   /api/admin/portal/members — issue a one-time access code.
 * DELETE /api/admin/portal/members — remove a member and their content.
 *
 * Every route re-checks the admin session. The page that renders the table is
 * guarded too, but the API is the authority: a URL typed directly must fail
 * exactly the same way as a click from the panel.
 */

import { NextResponse } from 'next/server';

import { audit, deleteMember, getUserById, issueAccessCode, listUsers, updateMember, PORTAL_ROLES, PORTAL_STATUSES, type PortalRole, type PortalStatus } from '@/lib/portal/users';
import { requireSession } from '@/lib/admin/guard';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  const users = await listUsers();
  return NextResponse.json({
    ok: true,
    users,
    counts: {
      total: users.length,
      pending: users.filter((user) => user.status === 'pending').length,
      approved: users.filter((user) => user.status === 'approved').length,
      suspended: users.filter((user) => user.status === 'suspended').length,
    },
  });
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
  if (!id) return NextResponse.json({ ok: false, error: 'Member id is required.' }, { status: 400 });

  const existing = await getUserById(id);
  if (!existing) return NextResponse.json({ ok: false, error: 'Member not found.' }, { status: 404 });

  const status = typeof body.status === 'string' && (PORTAL_STATUSES as readonly string[]).includes(body.status)
    ? (body.status as PortalStatus)
    : undefined;

  const role = typeof body.role === 'string' && (PORTAL_ROLES as readonly string[]).includes(body.role)
    ? (body.role as PortalRole)
    : undefined;

  const dateValue = (value: unknown): string | null | undefined => {
    if (value === null) return null;
    if (value === undefined) return undefined;
    const text = String(value).trim();
    if (!text) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
    return text;
  };

  const accessStart = dateValue(body.accessStart);
  const accessEnd = dateValue(body.accessEnd);

  if (accessStart === undefined || accessEnd === undefined) {
    return NextResponse.json(
      { ok: false, error: 'Dates must use the YYYY-MM-DD format.' },
      { status: 400 },
    );
  }

  if (accessStart && accessEnd && accessStart > accessEnd) {
    return NextResponse.json(
      { ok: false, error: 'The access start date must be before the end date.' },
      { status: 400 },
    );
  }

  const updated = await updateMember(
    id,
    {
      status,
      role,
      accessStart,
      accessEnd,
      organisation: typeof body.organisation === 'string' ? body.organisation.slice(0, 120) : undefined,
      note: typeof body.note === 'string' ? body.note.slice(0, 600) : undefined,
    },
    'admin',
  );

  return NextResponse.json({ ok: true, user: updated });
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

  const id = typeof body.id === 'string' ? body.id : '';
  if (!id) return NextResponse.json({ ok: false, error: 'Member id is required.' }, { status: 400 });

  const user = await getUserById(id);
  if (!user) return NextResponse.json({ ok: false, error: 'Member not found.' }, { status: 404 });

  const issued = await issueAccessCode(id, 'admin');
  return NextResponse.json({ ok: true, ...issued });
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!id) return NextResponse.json({ ok: false, error: 'Member id is required.' }, { status: 400 });

  await deleteMember(id, 'admin');
  await audit('admin', 'member.delete.confirmed', id);

  return NextResponse.json({ ok: true });
}

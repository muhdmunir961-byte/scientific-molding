/**
 * GET    /api/admin/portal/members — every portal member.
 * PATCH  /api/admin/portal/members — approve, reject, suspend, set role or dates.
 * POST   /api/admin/portal/members — add an email to the member list.
 * DELETE /api/admin/portal/members — remove a member and their content.
 *
 * Every route re-checks the admin session. The page that renders the table is
 * guarded too, but the API is the authority: a URL typed directly must fail
 * exactly the same way as a click from the panel.
 */

import { NextResponse } from 'next/server';

import {
  audit,
  createMember,
  deleteMember,
  getUserById,
  listUsers,
  updateMember,
  PORTAL_ROLES,
  PORTAL_STATUSES,
  type PortalRole,
  type PortalStatus,
} from '@/lib/portal/users';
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

  /*
   * Three outcomes, not two: "not sent" must stay distinct from "sent but
   * malformed". Treating both as undefined meant the panel's Approve button —
   * which sends only a status — was rejected for a date it never mentioned.
   */
  const INVALID_DATE = Symbol('invalid-date');

  const dateValue = (value: unknown): string | null | undefined | typeof INVALID_DATE => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const text = String(value).trim();
    if (!text) return null;
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : INVALID_DATE;
  };

  const accessStart = dateValue(body.accessStart);
  const accessEnd = dateValue(body.accessEnd);

  if (accessStart === INVALID_DATE || accessEnd === INVALID_DATE) {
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

/**
 * Add an email to the member list.
 *
 * ── Why this replaces the access code ───────────────────────────────────
 * The code was the way in before Google credentials existed, and the demo login
 * was the way in during setup. Both are gone: sign-in is Google only, so the
 * only question is who is allowed in. That is answered here, once, by the owner.
 *
 * The row is created approved by default. Approval exists to gate a stranger who
 * signed in on their own; an address typed deliberately by the owner is not a
 * stranger, and making them approve their own entry is busywork. `status` is
 * still accepted so an address can be added as `pending` when it should wait.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const role = typeof body.role === 'string' ? body.role : 'member';
  const status = typeof body.status === 'string' ? body.status : 'approved';

  if (!email) {
    return NextResponse.json({ ok: false, error: 'An email address is required.' }, { status: 400 });
  }
  if (!(PORTAL_ROLES as readonly string[]).includes(role)) {
    return NextResponse.json({ ok: false, error: 'Unknown role.' }, { status: 400 });
  }
  if (!(PORTAL_STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ ok: false, error: 'Unknown status.' }, { status: 400 });
  }

  try {
    const user = await createMember(email, role as PortalRole, {
      name: typeof body.name === 'string' ? body.name : undefined,
      status: status as PortalStatus,
      accessStart: typeof body.accessStart === 'string' ? body.accessStart : null,
      accessEnd: typeof body.accessEnd === 'string' ? body.accessEnd : null,
    });
    return NextResponse.json({ ok: true, user });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The member could not be added.';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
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

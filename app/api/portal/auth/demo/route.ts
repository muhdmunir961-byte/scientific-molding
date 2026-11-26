/**
 * POST /api/portal/auth/demo — sign in to the portal with the admin password.
 *
 * Only available when `PORTAL_DEMO_LOGIN=1`. A wrong password is delayed, and
 * the response does not say whether the feature is off or the password was
 * wrong when it is enabled — the disabled case is deliberately a 404 so an
 * unconfigured deployment looks like it has no such endpoint.
 */

import { NextResponse } from 'next/server';

import { checkPassword } from '@/lib/admin/auth';
import { isDemoLoginEnabled } from '@/lib/portal/config';
import { ensureDemoUser } from '@/lib/portal/demo';
import { createPortalToken, portalCookieOptions, PORTAL_COOKIE } from '@/lib/portal/session';
import { audit } from '@/lib/portal/users';

export const runtime = 'nodejs';

const FAILURE_DELAY_MS = 600;

export async function POST(request: Request): Promise<NextResponse> {
  if (!isDemoLoginEnabled()) {
    return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404 });
  }

  let password = '';
  try {
    const body = (await request.json()) as { password?: unknown };
    password = typeof body.password === 'string' ? body.password : '';
  } catch {
    password = '';
  }

  if (!checkPassword(password)) {
    await new Promise((resolve) => setTimeout(resolve, FAILURE_DELAY_MS));
    return NextResponse.json({ ok: false, error: 'Sign-in failed.' }, { status: 401 });
  }

  const user = await ensureDemoUser();
  const response = NextResponse.json({ ok: true, redirect: '/portal' });
  response.cookies.set(PORTAL_COOKIE, createPortalToken(user.id), portalCookieOptions());

  await audit(user.email, 'auth.demo', 'admin password');
  return response;
}

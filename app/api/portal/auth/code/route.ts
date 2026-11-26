/**
 * POST /api/portal/auth/code — sign in with a one-time access code.
 *
 * The fallback for members whose organisation blocks Google OAuth, and the way
 * an admin can onboard someone before Google credentials exist. The code is
 * issued in the admin panel, tied to one account, valid once, and expires after
 * fourteen days.
 *
 * Rate limiting is deliberately absent from this route: a code has 32^8
 * possibilities and is invalidated after one use, so a guessing loop is not a
 * credible attack. The endpoint does not reveal whether the code or the account
 * was the problem.
 */

import { NextResponse } from 'next/server';

import { createPortalToken, portalCookieOptions, PORTAL_COOKIE } from '@/lib/portal/session';
import { accessState, getUserById, redeemAccessCode } from '@/lib/portal/users';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  let code = '';
  try {
    const body = (await request.json()) as { code?: unknown };
    code = typeof body.code === 'string' ? body.code.trim() : '';
  } catch {
    code = '';
  }

  if (code.length < 6) {
    return NextResponse.json({ ok: false, error: 'Enter the code from your invitation.' }, { status: 400 });
  }

  const userId = await redeemAccessCode(code);
  if (!userId) {
    return NextResponse.json(
      { ok: false, error: 'That code is not valid, has been used, or has expired.' },
      { status: 401 },
    );
  }

  const user = await getUserById(userId);
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Account not found.' }, { status: 401 });
  }

  const response = NextResponse.json({
    ok: true,
    redirect: accessState(user) === 'active' ? '/portal' : '/portal/pending',
  });
  response.cookies.set(PORTAL_COOKIE, createPortalToken(user.id), portalCookieOptions());
  return response;
}

/**
 * GET /api/portal/auth/google/callback — finish the Google sign-in flow.
 *
 * Failure always lands on the login page with a short code rather than a stack
 * trace, because the person seeing it is a customer, not an operator. The
 * detail goes to the server log where an operator can find it.
 */

import { NextResponse } from 'next/server';

import { portalBaseUrl } from '@/lib/portal/config';
import { completeGoogleSignIn, OAUTH_STATE_COOKIE } from '@/lib/portal/google';
import { createPortalToken, portalCookieOptions, PORTAL_COOKIE } from '@/lib/portal/session';
import { audit, upsertGoogleUser } from '@/lib/portal/users';

export const runtime = 'nodejs';

/** Constant-time-ish comparison is unnecessary here: both sides are nonces of equal length. */
function stateMatches(a: string | undefined, b: string | undefined): boolean {
  return typeof a === 'string' && typeof b === 'string' && a.length === b.length && a === b;
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const base = portalBaseUrl(request);

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieState = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${OAUTH_STATE_COOKIE}=`))
    ?.slice(OAUTH_STATE_COOKIE.length + 1);

  if (url.searchParams.get('error')) {
    return NextResponse.redirect(`${base}/portal/login?error=cancelled`);
  }

  if (!code || !stateMatches(state ?? undefined, cookieState)) {
    return NextResponse.redirect(`${base}/portal/login?error=state`);
  }

  try {
    const identity = await completeGoogleSignIn(request, code);
    const user = await upsertGoogleUser(identity);

    const response = NextResponse.redirect(
      `${base}/portal${user.status === 'approved' ? '' : '/pending'}`,
    );

    response.cookies.set(PORTAL_COOKIE, createPortalToken(user.id), portalCookieOptions());
    response.cookies.delete(OAUTH_STATE_COOKIE);

    await audit(identity.email, 'auth.google', user.status);
    return response;
  } catch (error) {
    console.error('[portal] Google sign-in failed:', error);
    return NextResponse.redirect(`${base}/portal/login?error=signin`);
  }
}

/**
 * GET /api/portal/auth/google — start the Google sign-in flow.
 *
 * A random `state` is stored in a short-lived, httpOnly cookie and repeated in
 * the authorization URL. The callback refuses a code whose state does not match
 * that cookie, which stops an attacker from feeding the portal a code minted
 * for a different session.
 */

import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';

import { isGoogleConfigured, portalBaseUrl } from '@/lib/portal/config';
import { authorizationUrl, OAUTH_STATE_COOKIE, OAUTH_STATE_TTL_SECONDS } from '@/lib/portal/google';

export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const base = portalBaseUrl(request);

  if (!isGoogleConfigured()) {
    return NextResponse.redirect(`${base}/portal/login?error=google-unconfigured`);
  }

  const state = randomBytes(24).toString('hex');
  const response = NextResponse.redirect(authorizationUrl(request, state));

  response.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: OAUTH_STATE_TTL_SECONDS,
  });

  return response;
}

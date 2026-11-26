/**
 * POST /api/portal/auth/logout — clear the portal session.
 *
 * POST rather than GET: a link, a prefetch or an image tag must never be able to
 * sign a member out.
 */

import { NextResponse } from 'next/server';

import { clearedPortalCookie } from '@/lib/portal/session';

export const runtime = 'nodejs';

export async function POST(): Promise<NextResponse> {
  const response = NextResponse.json({ ok: true });
  response.headers.set('Set-Cookie', clearedPortalCookie());
  return response;
}

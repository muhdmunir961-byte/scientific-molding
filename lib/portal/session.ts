/**
 * Portal session — a signed, expiring cookie for the member portal.
 *
 * ── Why a second cookie instead of reusing the admin session ────────────
 * The admin cookie is a single boolean ("someone knows ADMIN_PASSWORD"). A
 * member session must identify *which* member, because every query is scoped
 * to that person's submissions, quiz attempts and access window. Sharing the
 * cookie would mean the admin session and a member session are interchangeable,
 * which they must never be.
 *
 * The format mirrors the admin session on purpose — `<subject>.<expiry>.<hmac>`
 * verified with `timingSafeEqual` — so there is one mental model for both.
 *
 * ── Why the user is re-read on every request ────────────────────────────
 * Suspending a member or shortening their access window has to take effect
 * immediately. A session that carried the status would keep a revoked member
 * inside for up to seven days. The cookie proves identity; the database decides
 * permission on every request.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

import { portalSecret } from './config';

export const PORTAL_COOKIE = 'smts_portal';

/** Seven days — long enough to be useful, short enough to expire a lost phone. */
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Constant-time string comparison over fixed-length digests. */
export function safeEqual(a: string, b: string): boolean {
  const left = createHmac('sha256', 'cmp').update(a).digest();
  const right = createHmac('sha256', 'cmp').update(b).digest();
  return timingSafeEqual(left, right);
}

/** True when the portal can issue sessions at all. */
export function isPortalAuthConfigured(): boolean {
  return portalSecret() !== '';
}

/**
 * Mint a session token for a user id.
 * @param userId portal user id
 */
export function createPortalToken(userId: string): string {
  const expiry = String(Date.now() + SESSION_TTL_MS);
  const subject = Buffer.from(userId, 'utf8').toString('base64url');
  const signature = createHmac('sha256', portalSecret())
    .update(`${subject}.${expiry}`)
    .digest('hex');
  return `${subject}.${expiry}.${signature}`;
}

/**
 * Verify a token and return the user id it names.
 * @returns the user id, or null when forged or expired
 */
export function verifyPortalToken(token: string | undefined): string | null {
  if (!token || !isPortalAuthConfigured()) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [subject, expiry, signature] = parts;
  if (!subject || !expiry || !signature) return null;
  if (!/^\d+$/.test(expiry) || !/^[0-9a-f]{64}$/.test(signature)) return null;

  const expected = createHmac('sha256', portalSecret())
    .update(`${subject}.${expiry}`)
    .digest('hex');

  if (!safeEqual(signature, expected)) return null;
  if (Number(expiry) <= Date.now()) return null;

  try {
    return Buffer.from(subject, 'base64url').toString('utf8');
  } catch {
    return null;
  }
}

/** Cookie options for the portal session. */
export function portalCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  };
}

/** A `Set-Cookie` value that clears the portal session. */
export function clearedPortalCookie(): string {
  return `${PORTAL_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;
}

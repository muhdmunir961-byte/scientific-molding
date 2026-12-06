/**
 * Server-side guard for portal pages and API routes.
 *
 * The cookie proves *who* is asking; this module decides *whether* they may.
 * Both pages and APIs go through the same two functions so a suspended member
 * cannot reach data through a route that forgot the access-window check.
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import type { PortalUser } from './users';
import { accessState, getUserById } from './users';
import { PORTAL_COOKIE, verifyPortalToken } from './session';

/** The signed-in member, or null. Does not check access. */
export async function currentUser(): Promise<PortalUser | null> {
  const store = await cookies();
  const userId = verifyPortalToken(store.get(PORTAL_COOKIE)?.value);
  if (!userId) return null;
  return getUserById(userId);
}

export interface PortalAccess {
  user: PortalUser;
  state: ReturnType<typeof accessState>;
}

/** The signed-in member together with their access state. */
export async function currentAccess(): Promise<PortalAccess | null> {
  const user = await currentUser();
  if (!user) return null;
  return { user, state: accessState(user) };
}

/** A 401/403 JSON response for portal APIs. */
export function portalFail(error: string, status = 401): NextResponse {
  return NextResponse.json({ ok: false, error }, { status });
}

/**
 * Require an active member for an API route.
 *
 * Returns either `{ access }` or `{ response }` — the caller returns the
 * response untouched, so the difference between "not signed in" (401) and
 * "access ended" (403) stays visible to the client.
 */
export async function requireActiveMember(): Promise<
  { access: PortalAccess; response?: never } | { access?: never; response: NextResponse }
> {
  const access = await currentAccess();

  if (!access) return { response: portalFail('Sign in to continue.', 401) };

  if (access.state !== 'active') {
    return {
      response: portalFail(
        'Your portal access is not active. Contact the administrator.',
        403,
      ),
    };
  }

  return { access };
}

/**
 * True when the member may moderate the forum.
 *
 * `owner` is included: the owner pays for the programme, so there is no
 * moderation action the person who owns the material should be blocked from.
 */
export function canModerate(user: PortalUser): boolean {
  return user.role === 'trainer' || user.role === 'admin' || user.role === 'owner';
}

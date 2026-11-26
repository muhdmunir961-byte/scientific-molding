/**
 * Google sign-in — the portal's primary identity provider.
 *
 * ── Flow ────────────────────────────────────────────────────────────────
 *   1. `/api/portal/auth/google`        → redirect to Google with a state nonce
 *   2. Google asks the member to choose an account and consent
 *   3. `/api/portal/auth/google/callback` → verify state, exchange the code,
 *      read the profile, upsert the member, set the session cookie
 *
 * ── Why the profile is fetched from the userinfo endpoint ──────────────
 * The ID token could be decoded locally, but that means either adding a JWT
 * library or re-implementing signature verification. Google's userinfo
 * endpoint is called with the access token over TLS and returns the verified
 * `email_verified` flag; that is one authenticated request instead of a
 * security-critical parser.
 *
 * ── Why a new account lands in `pending` ───────────────────────────────
 * Google proves the address belongs to the person signing in. It says nothing
 * about whether that person paid for a module or is even a customer. Approval
 * is the trainer's decision and is never inferred from a successful login.
 */

import { googleConfig, isGoogleConfigured, portalBaseUrl } from './config';

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';

/** Only these two scopes are needed: prove identity, read the profile. */
const SCOPES = 'openid email profile';

/** The callback URL Google must be configured with. */
export function redirectUri(request: Request): string {
  return `${portalBaseUrl(request)}/api/portal/auth/google/callback`;
}

/** Build the consent-screen URL. */
export function authorizationUrl(request: Request, state: string): string {
  const { clientId } = googleConfig();
  const url = new URL(AUTH_ENDPOINT);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri(request));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', SCOPES);
  url.searchParams.set('state', state);
  url.searchParams.set('prompt', 'select_account');
  url.searchParams.set('access_type', 'online');
  return url.toString();
}

interface TokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface UserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

/** Exchange the authorization code for an access token. */
async function exchangeCode(request: Request, code: string): Promise<string> {
  const { clientId, clientSecret } = googleConfig();

  const response = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri(request),
      grant_type: 'authorization_code',
    }),
    cache: 'no-store',
  });

  const json = (await response.json().catch(() => ({}))) as TokenResponse;
  if (!response.ok || !json.access_token) {
    throw new Error(json.error_description ?? 'Google rejected the authorization code.');
  }
  return json.access_token;
}

export interface VerifiedIdentity {
  sub: string;
  email: string;
  name: string;
  picture: string;
}

/**
 * Complete the sign-in: exchange the code and read a verified identity.
 * Refuses an unverified email — that address is the account key.
 */
export async function completeGoogleSignIn(
  request: Request,
  code: string,
): Promise<VerifiedIdentity> {
  if (!isGoogleConfigured()) {
    throw new Error('Google sign-in is not configured.');
  }

  const accessToken = await exchangeCode(request, code);

  const response = await fetch(USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });

  const profile = (await response.json().catch(() => ({}))) as UserInfo;

  if (!response.ok || !profile.sub || !profile.email) {
    throw new Error('Google did not return a usable profile.');
  }
  if (profile.email_verified !== true) {
    throw new Error('This Google address is not verified.');
  }

  return {
    sub: profile.sub,
    email: profile.email,
    name: profile.name ?? profile.email.split('@')[0] ?? 'Member',
    picture: profile.picture ?? '',
  };
}

/** Cookie holding the OAuth state nonce while the consent screen is open. */
export const OAUTH_STATE_COOKIE = 'smts_oauth_state';

/** How long the state cookie is valid, in seconds. */
export const OAUTH_STATE_TTL_SECONDS = 600;

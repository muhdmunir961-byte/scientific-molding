/**
 * Portal configuration — capability detection for the member portal.
 *
 * ── Why capability detection, like the admin panel ───────────────────────
 * The portal has three optional integrations: Google sign-in, Cloudflare D1
 * (its datastore) and Cloudflare R2 (file storage). Local development has
 * none of them; production has all three. Probing each one means the portal
 * can be built and reviewed before the Google Cloud project exists, and the
 * UI says plainly what is missing instead of failing at the first click.
 *
 * The one thing that never degrades is the session check: a missing secret
 * makes the portal refuse to issue a session, not fall open.
 */

const read = (name: string): string => (process.env[name] ?? '').trim();

export const PORTAL_ENV = {
  accountId: 'PORTAL_D1_ACCOUNT_ID',
  databaseId: 'PORTAL_D1_DATABASE_ID',
  d1Token: 'PORTAL_D1_TOKEN',
  sessionSecret: 'PORTAL_SESSION_SECRET',
  googleClientId: 'GOOGLE_CLIENT_ID',
  googleClientSecret: 'GOOGLE_CLIENT_SECRET',
  baseUrl: 'PORTAL_BASE_URL',
  r2AccountId: 'R2_ACCOUNT_ID',
  r2AccessKeyId: 'R2_ACCESS_KEY_ID',
  r2SecretAccessKey: 'R2_SECRET_ACCESS_KEY',
  r2Bucket: 'R2_BUCKET',
  r2PublicUrl: 'R2_PUBLIC_URL',
} as const;

/** D1 settings. Throws when called unconfigured — callers check first. */
export function d1Config() {
  return {
    accountId: read(PORTAL_ENV.accountId),
    databaseId: read(PORTAL_ENV.databaseId),
    token: read(PORTAL_ENV.d1Token),
  };
}

/** Whether the datastore is configured. */
export function isPortalDbConfigured(): boolean {
  const c = d1Config();
  return c.accountId !== '' && c.databaseId !== '' && c.token !== '';
}

/** Whether Google OAuth credentials exist. */
export function isGoogleConfigured(): boolean {
  return read(PORTAL_ENV.googleClientId) !== '' && read(PORTAL_ENV.googleClientSecret) !== '';
}

/** Google OAuth settings. */
export function googleConfig() {
  return {
    clientId: read(PORTAL_ENV.googleClientId),
    clientSecret: read(PORTAL_ENV.googleClientSecret),
  };
}

/**
 * Public origin the OAuth callback is built from.
 *
 * Explicit config wins so a preview deployment does not register a callback
 * for the wrong host; the request origin is the fallback for development.
 */
export function portalBaseUrl(request: Request): string {
  const configured = read(PORTAL_ENV.baseUrl);
  if (configured) return configured.replace(/\/+$/, '');
  return new URL(request.url).origin;
}

/** Session signing secret. Empty means "cannot sign in". */
export function portalSecret(): string {
  return (
    read(PORTAL_ENV.sessionSecret) ||
    read('ADMIN_SESSION_SECRET') ||
    read('ADMIN_PASSWORD')
  );
}

/** R2 settings for portal file storage. */
export function portalR2Config() {
  return {
    accountId: read(PORTAL_ENV.r2AccountId),
    accessKeyId: read(PORTAL_ENV.r2AccessKeyId),
    secretAccessKey: read(PORTAL_ENV.r2SecretAccessKey),
    bucket: read(PORTAL_ENV.r2Bucket),
    publicUrl: read(PORTAL_ENV.r2PublicUrl).replace(/\/+$/, ''),
  };
}

/** Whether portal uploads can be stored outside the container. */
export function isPortalR2Configured(): boolean {
  const c = portalR2Config();
  return (
    c.accountId !== '' &&
    c.accessKeyId !== '' &&
    c.secretAccessKey !== '' &&
    c.bucket !== '' &&
    c.publicUrl !== ''
  );
}

/**
 * Whether the admin password may also open the member portal.
 *
 * Off unless `PORTAL_DEMO_LOGIN=1`. See `lib/portal/demo.ts` for why this is a
 * switch rather than a fixed behaviour.
 */
export function isDemoLoginEnabled(): boolean {
  const value = read('PORTAL_DEMO_LOGIN').toLowerCase();
  return value === '1' || value === 'true' || value === 'yes';
}

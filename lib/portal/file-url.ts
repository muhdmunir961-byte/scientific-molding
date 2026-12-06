/**
 * Portal file URLs — pure. No node:, no crypto, no env.
 *
 * ── Why this is a separate module from `files.ts` ───────────────────────
 * `files.ts` signs an S3 request, so it imports `node:crypto`. A client
 * component that only needs to build a link must not pull that in: Turbopack
 * refuses to bundle a node builtin into a browser chunk and fails the whole
 * `next build`. This already happened once in this project with the video
 * store, so the pure half is separate from the start.
 *
 * Nothing here holds a secret, and nothing here decides access — the route does
 * that. This is only the naming convention.
 */

/** Prefix every portal object lives under. Site images use `images/…`. */
export const PORTAL_KEY_PREFIX = 'portal/files/';

/**
 * The R2 object key for a stored URL or key.
 * @param {string} stored full public URL, or `portal/files/…`
 * @returns {string} the key, or '' when it is not a portal object
 */
export function objectKeyFor(stored: string): string {
  if (!stored) return '';

  let value = stored;
  if (/^https?:\/\//.test(value)) {
    /*
     * The host is not checked here on purpose: the stored value is written by
     * the uploader, and matching it against a configured base would make this
     * function depend on env, which is what stops it being usable in a client
     * component. The route re-derives the key and rejects anything that is not
     * under the portal prefix, which is the check that matters.
     */
    try {
      value = new URL(value).pathname;
    } catch {
      return '';
    }
    if (value.startsWith('/')) value = value.slice(1);
  }

  if (!value.startsWith(PORTAL_KEY_PREFIX)) return '';
  /* Reject traversal before the key reaches a signed URL. */
  if (value.includes('..')) return '';
  return value;
}

/**
 * The URL a member should use for a stored file.
 * @param {string} stored
 * @returns {string} '' when the value is not a portal object
 */
export function portalFileUrl(stored: string): string {
  const key = objectKeyFor(stored);
  return key ? `/api/portal/files/${key}` : '';
}

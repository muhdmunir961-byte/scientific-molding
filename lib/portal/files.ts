/**
 * Portal files — the gate between a member's browser and the bucket.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  THE PROBLEM THIS SOLVES
 *
 *  Portal documents were served straight from the bucket's public domain:
 *
 *      https://assets.scientificmoldings.com/portal/files/docs/…pdf
 *
 *  Anyone who learned that URL could read the material — no session, no
 *  expiry, forever. That is the opposite of what a paid course sells. The
 *  public domain has to stay, because the site's own photographs are served
 *  from it, so the fix cannot be "turn public access off".
 *
 *  So the bytes are fetched by the app, with an S3 signature, and handed out
 *  under a session check:
 *
 *      /api/portal/files/<key>   ← only an active member gets a 200
 *
 *  ── What this does and does not guarantee ───────────────────────────────
 *  It guarantees every MEMBER-FACING link goes through the check, and that a
 *  signed-out visitor gets a redirect instead of a PDF. It does not make the
 *  object unreachable at its own bucket URL, because the bucket is public for
 *  the rest of the site. Airtight would need a second, private bucket — this
 *  is the honest 95%: the link a member shares, a saved page and a search
 *  result all stop working, and only a URL scraped from the bucket itself
 *  survives.
 * ════════════════════════════════════════════════════════════════════════
 */

import { signGetRequest } from '@/lib/admin/sigv4';
import { isPortalR2Configured, portalR2Config } from './config';

/*
 * The URL helpers live in `file-url.ts` because they are pure: a client
 * component needs them, and importing this module would drag `node:crypto` into
 * a browser chunk and fail the build. Re-exported so a server caller has one
 * import.
 */
export { objectKeyFor, PORTAL_KEY_PREFIX, portalFileUrl } from './file-url';

/** Content type from the file extension. */
export function contentTypeFor(key: string): string {
  const ext = key.slice(key.lastIndexOf('.') + 1).toLowerCase();
  switch (ext) {
    case 'pdf':
      return 'application/pdf';
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'xls':
      return 'application/vnd.ms-excel';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'doc':
      return 'application/msword';
    case 'pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case 'csv':
      return 'text/csv; charset=utf-8';
    case 'zip':
      return 'application/zip';
    default:
      return 'application/octet-stream';
  }
}

/**
 * Fetch one object from R2 with a signed request.
 *
 * `range` is forwarded untouched. S3 signs only `host` and the `x-amz-*`
 * headers, so a `Range` header does not invalidate the signature — which is
 * what lets a PDF viewer page through a 20 MB file instead of pulling all of it.
 *
 * @param {string} key
 * @param {string|null} range the client's `Range` header, if it sent one
 * @returns {Promise<Response>}
 */
export async function readPortalObject(key: string, range: string | null): Promise<Response> {
  if (!isPortalR2Configured()) {
    return new Response('File storage is not configured.', { status: 503 });
  }

  const cfg = portalR2Config();
  const { url, headers } = signGetRequest({
    accountId: cfg.accountId,
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    bucket: cfg.bucket,
    key,
  });

  if (range) headers.Range = range;

  return fetch(url, {
    headers,
    // A PDF viewer can hold a request open a long time on a slow connection.
    signal: AbortSignal.timeout(60_000),
  });
}

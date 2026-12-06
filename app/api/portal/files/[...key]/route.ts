/**
 * GET /api/portal/files/<key> — stream one stored document to a signed-in member.
 *
 * ── Why a route rather than a signed URL handed to the browser ──────────
 * A presigned R2 URL would also work, but it puts the authorisation in the URL:
 * a member could copy it into a chat and it would keep working until it expired,
 * and the expiry is the only control. Routing the bytes through the app means
 * the check happens on every single request — including every page of a PDF the
 * viewer asks for — and the link a member sees is one that only works while they
 * are signed in.
 *
 * ── Why the response is streamed ────────────────────────────────────────
 * These are 1–20 MB PDFs and spreadsheets. Buffering one into memory per request
 * would be the single easiest way to take the container down, so the body is
 * passed through as the web stream it already is.
 *
 * ── Why `Range` is forwarded ────────────────────────────────────────────
 * Without it a 20 MB PDF is downloaded in full before the first page renders.
 * The signature covers only the host and the `x-amz-*` headers, so forwarding a
 * client range keeps the request valid.
 */

import { NextResponse } from 'next/server';

import { requireSession } from '@/lib/admin/guard';
import { requireActiveMember } from '@/lib/portal/guard';
import {
  contentTypeFor,
  objectKeyFor,
  readPortalObject,
} from '@/lib/portal/files';

export const runtime = 'nodejs';

/**
 * Headers that must not simply be copied through.
 *
 * `content-encoding` is the one that matters: if R2 answered with a compressed
 * body and that header travelled while the bytes did not arrive compressed (or
 * the reverse), the browser renders a broken PDF with no error. `content-length`
 * is dropped because the stream is re-framed.
 */
const SKIP_HEADERS = new Set([
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
]);

export async function GET(
  request: Request,
  context: { params: Promise<{ key: string[] }> },
): Promise<Response> {
  /*
   * Two kinds of caller, and both are checked.
   *
   * A member reads their own course material; an admin opens the file attached
   * to a submission they are reviewing. They hold different cookies, so
   * requiring a member session would lock the reviewer out of the very file
   * they are meant to review. Either pass is accepted, nothing else is.
   */
  const member = await requireActiveMember();
  if (member.response) {
    const admin = await requireSession();
    if (admin) return admin;
  }

  const { key: segments } = await context.params;
  const key = objectKeyFor(segments.join('/'));
  if (!key) {
    return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404 });
  }

  let upstream: Response;
  try {
    upstream = await readPortalObject(key, request.headers.get('range'));
  } catch (error) {
    console.error('[portal] file read failed:', key, error);
    return NextResponse.json({ ok: false, error: 'The file could not be read.' }, { status: 502 });
  }

  if (!upstream.ok && upstream.status !== 206) {
    /*
     * 404 from R2 is reported as 404 to the member: a missing file is a missing
     * file. Anything else is an upstream fault, and saying so is more useful
     * than pretending the document does not exist.
     */
    const status = upstream.status === 404 ? 404 : 502;
    return NextResponse.json(
      { ok: false, error: status === 404 ? 'Not found.' : 'The file could not be read.' },
      { status },
    );
  }

  const headers = new Headers();
  for (const [name, value] of upstream.headers) {
    if (!SKIP_HEADERS.has(name.toLowerCase())) headers.set(name, value);
  }

  /*
   * `inline` rather than `attachment`: the whole point is that a member reads the
   * material inside the portal. The filename is a courtesy for the browser's
   * "save" dialogue, which a PDF viewer still offers — no download is prevented,
   * and pretending otherwise would be a promise the browser does not keep.
   */
  const filename = key.slice(key.lastIndexOf('/') + 1);
  headers.set('Content-Type', headers.get('content-type') ?? contentTypeFor(key));
  headers.set('Content-Disposition', `inline; filename="${filename.replace(/"/g, '')}"`);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Content-Type-Options', 'nosniff');

  return new Response(upstream.body, {
    status: upstream.status,
    headers,
  });
}

/**
 * POST /api/admin/images — upload an image into one of the six slots.
 *
 * ── Why the slot name is validated against a fixed list ─────────────────
 * The slot becomes part of an object key and, on the local fallback, part of a
 * filesystem path. Accepting an arbitrary string there would open path
 * traversal (`../../`). Restricting it to the six known names closes that
 * entirely: an unknown slot is rejected before any path is constructed.
 *
 * ── Why the ORIGINAL bytes are stored, not a resized copy ───────────────
 * `next/image` already resizes and re-encodes per request and per breakpoint,
 * from the stored original. Resizing on upload would bake one size in, lose
 * quality permanently, and require a native image library in the deploy. The
 * panel's job is to get the best available bytes into place.
 *
 * The consequence is that an oversized upload is stored in full, which is why
 * there is an 8 MB ceiling and a clear error stating the recommended
 * dimensions for each slot.
 */

import { NextResponse } from 'next/server';

import { readImagesManifest, saveImagesManifest } from '@/lib/admin/content-store';
import { requireSession, fail } from '@/lib/admin/guard';
import { IMAGE_SLOTS, slotsByGroup, type ImageSlotName } from '@/lib/admin/image-slots';
import { storeImage, validateImage } from '@/lib/admin/store';
import { readGalleryFile } from '@/lib/admin/gallery-store';
import { PHOTO_CATEGORIES } from '@/lib/modules';

export const runtime = 'nodejs';

/**
 * GET /api/admin/images — the current manifest, or a list of the slots.
 *
 *   ?manifest=1   → the saved paths, keyed by content key
 *   (no param)    → the slot definitions, for a client that wants to render them
 *
 * ── Why the manifest is read from here and not from the content route ────
 * `PAGE_IMAGES` is not a content module an operator edits as text — it is the
 * output of the upload pipeline. Reading it through the text-content route was
 * the second half of the "Unknown module" bug: the images manifest had no
 * registry entry, so the route returned `null` and the page rendered nothing.
 * Keeping the read and the write on the same route means they cannot disagree
 * about where the manifest lives.
 *
 * @param {Request} request
 * @returns {Promise<NextResponse>}
 */
export async function GET(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  const wantsManifest = new URL(request.url).searchParams.get('manifest');

  if (wantsManifest === '1') {
    const response = NextResponse.json({
      ok: true,
      data: {
        values: await readImagesManifest(),
        galleries: await readGalleryFile(),
        categories: PHOTO_CATEGORIES,
      },
    });
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    return response;
  }

  return NextResponse.json({
    ok: true,
    data: { groups: slotsByGroup(), slots: IMAGE_SLOTS },
  });
}

/**
 * @param {Request} request multipart/form-data with `slot` and `file`
 * @returns {Promise<NextResponse>}
 */
export async function PUT(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail('Expected JSON with the image paths to publish.');
  }

  const input = (body && typeof body === 'object' ? (body as { values?: unknown }).values : null);
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return fail('Expected an image-path map.');
  }

  const allowedKeys = new Set<string>(Object.values(IMAGE_SLOTS).map((slot) => slot.key));
  const values: Record<string, string> = {};
  for (const [key, raw] of Object.entries(input as Record<string, unknown>)) {
    if (!allowedKeys.has(key)) continue;
    if (typeof raw !== 'string' || raw.length > 2048) {
      return fail(`Invalid image path for "${key}".`);
    }
    const value = raw.trim();
    if (value && !value.startsWith('/') && !/^https:\/\//i.test(value)) {
      return fail(`Image path for "${key}" must be a site path or HTTPS URL.`);
    }
    values[key] = value;
  }

  try {
    const result = await saveImagesManifest(values);
    return NextResponse.json({ ok: true, data: result });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown error';
    return fail(`Image paths were uploaded but not published. ${detail}`, 502);
  }
}

/** Upload bytes into the slot's R2 key. Publish the returned path with PUT. */
export async function POST(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('Expected a multipart form upload.');
  }

  const slot = String(form.get('slot') ?? '');
  if (!(slot in IMAGE_SLOTS)) {
    return fail(`Unknown image slot "${slot}".`);
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return fail('No file was attached.');
  }

  const problem = validateImage({ type: file.type, size: file.size }, slot);
  if (problem) return fail(problem);

  const buffer = Buffer.from(await file.arrayBuffer());
  const slotName = slot as ImageSlotName;
  const spec = IMAGE_SLOTS[slotName];

  try {
    const stored = await storeImage({
      slot,
      body: buffer,
      contentType: file.type,
    });

    return NextResponse.json({
      ok: true,
      data: {
        slot,
        /** Content key the path belongs to, e.g. `trainerPortrait`. */
        key: spec.key,
        path: stored.path,
        storage: stored.storage,
        width: spec.width,
        height: spec.height,
        message:
          stored.storage === 'r2'
            ? 'Uploaded to R2. Save the Images group to publish the new path.'
            : 'Saved to the local filesystem (R2 not configured). Save the Images group to publish the new path.',
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown error';
    return fail(`Upload failed. ${detail}`, 502);
  }
}

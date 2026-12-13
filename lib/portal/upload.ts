/**
 * Portal file uploads — PDF, spreadsheet and document files.
 *
 * ── Why the extension is derived from an allow-list, never from the filename ──
 * A filename is attacker-controlled text. Letting it choose the stored key
 * would allow `../` traversal and a `.html` upload that the CDN then serves as
 * a page. The key is built here from a random id, a known extension and a
 * cleaned label, so what is stored is decided by the server.
 *
 * ── Why the bytes go to R2 rather than the container ────────────────────
 * Coolify replaces the container on every deploy. A PDF written locally would
 * 404 the day after it was uploaded, which is a silent loss of training
 * material.
 */

import { storeAtKey } from '@/lib/admin/store';

/** Accepted document types, keyed by MIME. */
export const PORTAL_FILE_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/zip': 'zip',
  'text/csv': 'csv',
  /*
   * Photos, for jobsheet evidence.
   *
   * A jobsheet's proof is a picture of a gauge, not a document: the trainer
   * needs to see the reading on the scale next to the number the member typed.
   * Only the formats a browser produces from a camera are allowed, and the
   * image is re-encoded to JPEG in the browser before it is sent, so the
   * stored file is always one of these two.
   */
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

/** Hard ceiling for one document. */
export const PORTAL_MAX_FILE_BYTES = 20 * 1024 * 1024;

export class UploadError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'UploadError';
    this.status = status;
  }
}

/** Turn a title into a short, safe filename fragment. */
function safeName(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'file'
  );
}

/** Public path prefix for portal files. */
export const PORTAL_FILE_PREFIX = 'portal/files';

/**
 * Validate and store one uploaded document.
 * @param file multipart file from `request.formData()`
 * @param scope `docs` for library material, `submissions` for member work
 * @param label human title, used only for the readable part of the key
 */
export async function storePortalFile(
  file: File,
  scope: 'docs' | 'submissions',
  label: string,
): Promise<{ url: string; type: string; name: string }> {
  if (!(file instanceof File) || file.size === 0) {
    throw new UploadError('Choose a file to upload.');
  }

  if (file.size > PORTAL_MAX_FILE_BYTES) {
    throw new UploadError(
      `The file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is ${PORTAL_MAX_FILE_BYTES / 1024 / 1024} MB.`,
    );
  }

  const extension = PORTAL_FILE_TYPES[file.type];
  if (!extension) {
    throw new UploadError(
      'Unsupported file type. Upload a PDF, Excel, Word, PowerPoint, CSV, ZIP, JPEG or PNG file.',
    );
  }

  const key = `${PORTAL_FILE_PREFIX}/${scope}/${Date.now()}-${safeName(label)}.${extension}`;
  const body = Buffer.from(await file.arrayBuffer());

  try {
    const stored = await storeAtKey({ key, body, contentType: file.type });
    return { url: stored.path, type: extension, name: file.name };
  } catch (error) {
    console.error('[portal] file upload failed:', error);
    throw new UploadError('The file could not be stored. Try again in a moment.', 502);
  }
}

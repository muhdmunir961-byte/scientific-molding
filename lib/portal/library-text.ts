/**
 * The owner's documents, as blocks the portal can render.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THIS EXISTS
 *
 *  The library used to show each document in an <iframe> pointed at the PDF.
 *  On a phone that is a viewer inside a page — pinch to zoom, its own toolbar,
 *  its own download button — and nothing about it looks like the rest of the
 *  portal. The material is the product here, so it is served as a page: the
 *  text is extracted once from the owner's PDFs by `scripts/pdf-to-content.py`
 *  and committed beside the lessons, and the portal renders headings, lists and
 *  paragraphs in its own type.
 *
 *  ── Why the text is committed rather than extracted at build time ───────
 *  The PDFs do not change, and a build step that needs a PDF parser would put
 *  a dependency on the deploy path to produce the same bytes every time. The
 *  committed JSON is reviewable in a diff, which the PDF is not: a wrong figure
 *  or a dropped paragraph shows up when the file is read, not after a deploy.
 *
 *  ── What is deliberately not here ───────────────────────────────────────
 *  No PDF parsing at runtime, no OCR. A document with no extractable text and
 *  no page image returns null, and the page says so plainly rather than
 *  pretending the material is there.
 * ════════════════════════════════════════════════════════════════════════
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export type DocBlock =
  | { type: 'page'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'p'; text: string }
  | { type: 'li'; text: string }
  | { type: 'num'; text: string };

export interface DocContent {
  slug: string;
  pages: number;
  blocks: DocBlock[];
  /** A scanned page lifted out of the PDF as a JPEG, served from /public. */
  image?: string;
}

const DIR = 'content/portal/library';

/**
 * The slug a document's text is stored under.
 *
 * Taken from the file the document points at (`…/sim-materials-proposal.pdf` →
 * `sim-materials-proposal`), not from its title: a title is prose the trainer
 * can edit, and a rename must not orphan the content.
 */
export function librarySlug(fileUrl: string): string {
  const name = fileUrl.split('/').pop() ?? '';
  return name.replace(/\.[a-z0-9]+$/i, '');
}

export async function readDocContent(fileUrl: string): Promise<DocContent | null> {
  const slug = librarySlug(fileUrl);
  if (!slug) return null;

  try {
    const raw = await readFile(join(process.cwd(), DIR, `${slug}.json`), 'utf8');
    const parsed = JSON.parse(raw) as DocContent;
    if (!parsed || !Array.isArray(parsed.blocks)) return null;
    return parsed;
  } catch {
    /* No extracted content for this document — the page falls back to saying so. */
    return null;
  }
}

/** The public path for a scanned page image, if the document has one. */
export function docImagePath(content: DocContent): string | null {
  return content.image ? `/library/${content.image}` : null;
}

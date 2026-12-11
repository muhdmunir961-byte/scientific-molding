import Link from 'next/link';
import { notFound } from 'next/navigation';

import { listDocuments } from '@/lib/portal/content';
import { formatDay, fileLabel } from '@/lib/portal/format';
import { currentAccess } from '@/lib/portal/guard';
import { findPortalModule } from '@/lib/portal/modules';
import { recordDocumentView } from '@/lib/portal/progress';
import { portalFileUrl } from '@/lib/portal/file-url';
import { readDocContent } from '@/lib/portal/library-text';

import DocReader from './DocReader';
import SheetPreview from './SheetPreview';

export const dynamic = 'force-dynamic';

/**
 * In-portal document viewer.
 *
 * ── Why the file is not linked directly from the library ────────────────
 * The point of the portal is that a member reads the material here. Opening a
 * PDF in a new tab hands them a URL they can share, and loses the sidebar, the
 * module context and the "mark as read" signal.
 *
 * ── Why a PDF is no longer embedded ─────────────────────────────────────
 * It used to be an <iframe>, which on a phone is a PDF viewer inside the page:
 * pinch-to-zoom, its own toolbar, its own download button, and type that
 * belongs to the viewer rather than to the portal. The owner's documents are
 * now extracted to text once (`scripts/pdf-to-content.py`) and rendered here as
 * headings, paragraphs and lists. The PDF is still the source of truth and is
 * still stored, but nobody has to leave the page to read it.
 *
 * A document with no extracted text falls back to the embedded file, because a
 * page that says "cannot be shown" would lose material that does exist.
 *
 * Spreadsheets keep their generated preview (`content/portal/sheets`); the
 * original file stays available only to a signed-in member.
 */
export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const access = await currentAccess();
  if (!access) return null;

  const documents = await listDocuments();
  const document = documents.find((entry) => entry.id === id);
  if (!document) notFound();

  await recordDocumentView(access.user.id, document.id);

  /*
   * The gated URL, never `document.file_url`.
   *
   * `file_url` is the bucket's public address, so anything that renders it hands
   * out a link that works without a session. `portalFileUrl` returns
   * `/api/portal/files/<key>`, which answers only to a signed-in member.
   */
  const fileHref = portalFileUrl(document.file_url);

  /* The extracted text, if the document has any. Read from a committed file;
     nothing is parsed at request time. */
  const content = document.file_type === 'pdf' ? await readDocContent(document.file_url) : null;

  const module = document.module_slug ? findPortalModule(document.module_slug) : null;

  return (
    <>
      <Link
        className="portal-back"
        href={module ? `/portal/modules/${module.slug}` : '/portal/library'}
      >
        ← {module ? module.title : 'Library'}
      </Link>

      <p className="portal-eyebrow">
        {document.kind} · {fileLabel(document.file_type)} · v{document.version}
      </p>
      <h1 className="portal-title">{document.title}</h1>
      <p className="portal-lead">
        {document.description || 'Training material.'}
        {' '}Added {formatDay(document.created_at)}.
      </p>

      {content && (content.blocks.length > 0 || content.image) ? (
        <DocReader content={content} />
      ) : document.file_type === 'pdf' && fileHref ? (
        <div className="portal-viewer">
          <div className="portal-viewer-head">
            <strong>{document.title}</strong>
            <span className="portal-badge">{fileLabel(document.file_type)}</span>
            <span className="portal-small portal-muted" style={{ marginLeft: 'auto' }}>
              Scroll inside the frame to read all pages.
            </span>
          </div>
          <iframe
            src={`${fileHref}#view=FitH`}
            title={document.title}
            loading="lazy"
          />
        </div>
      ) : document.file_type === 'xlsx' || document.file_type === 'xls' ? (
        <SheetPreview title={document.title} documentId={document.id} fileUrl={document.file_url} />
      ) : (
        <div className="portal-card">
          <p className="portal-small" style={{ margin: 0 }}>
            This file type cannot be previewed in the browser.
            {fileHref ? (
              <>
                {' '}
                <a href={fileHref} target="_blank" rel="noopener noreferrer">
                  Open the file
                </a>
                .
              </>
            ) : null}
          </p>
        </div>
      )}

      {module && (
        <p className="portal-small portal-muted" style={{ marginTop: 16 }}>
          Part of <Link href={`/portal/modules/${module.slug}`}>{module.title}</Link>.
          Opening this document counts towards your module progress.
        </p>
      )}
    </>
  );
}


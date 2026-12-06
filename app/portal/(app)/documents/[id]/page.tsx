import Link from 'next/link';
import { notFound } from 'next/navigation';

import { listDocuments } from '@/lib/portal/content';
import { formatDay, fileLabel } from '@/lib/portal/format';
import { currentAccess } from '@/lib/portal/guard';
import { findPortalModule } from '@/lib/portal/modules';
import { recordDocumentView } from '@/lib/portal/progress';
import { portalFileUrl } from '@/lib/portal/file-url';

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
 * PDFs render in an embedded frame from the same private URL. Spreadsheets
 * cannot, so they use a generated preview (`content/portal/sheets`) and the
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

      {document.file_type === 'pdf' && fileHref ? (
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


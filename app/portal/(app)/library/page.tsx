import Link from 'next/link';

import { DOCUMENT_KIND_LABELS, listDocuments, type DocumentKind } from '@/lib/portal/content';
import { formatDay, fileLabel } from '@/lib/portal/format';
import { findPortalModule } from '@/lib/portal/modules';

export const dynamic = 'force-dynamic';

const KINDS = Object.keys(DOCUMENT_KIND_LABELS) as DocumentKind[];

/**
 * The library — every published document, filterable by kind.
 *
 * Filtering happens through the URL rather than client state, so a link to
 * "all SOPs" can be shared in a forum reply and the back button behaves.
 */
export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const { kind } = await searchParams;
  const activeKind = kind && KINDS.includes(kind as DocumentKind) ? (kind as DocumentKind) : null;

  const documents = await listDocuments(activeKind ? { kind: activeKind } : {});

  return (
    <>
      <p className="portal-eyebrow">Library</p>
      <h1 className="portal-title">Documents and templates</h1>
      <p className="portal-lead">
        Training material, scope documents, SOPs, job sheets and formats — the files
        that go with the seven modules, kept in one place.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        <Link
          href="/portal/library"
          className="portal-badge"
          data-tone={activeKind ? undefined : 'dark'}
          style={{ textDecoration: 'none' }}
        >
          All ({documents.length && !activeKind ? documents.length : undefined})
        </Link>
        {KINDS.map((entry) => (
          <Link
            key={entry}
            href={`/portal/library?kind=${entry}`}
            className="portal-badge"
            data-tone={activeKind === entry ? 'dark' : undefined}
            style={{ textDecoration: 'none' }}
          >
            {DOCUMENT_KIND_LABELS[entry]}
          </Link>
        ))}
      </div>

      {documents.length === 0 ? (
        <p className="portal-empty">
          Nothing published in this category yet. The trainer adds documents from the
          admin panel.
        </p>
      ) : (
        <div className="portal-rows">
          {documents.map((doc) => {
            const module = doc.module_slug ? findPortalModule(doc.module_slug) : null;
            return (
              <div key={doc.id} className="portal-row">
                <div className="portal-row-main">
                  <span className="portal-doc-kind">
                    {DOCUMENT_KIND_LABELS[doc.kind as DocumentKind] ?? doc.kind}
                    {' · '}
                    {fileLabel(doc.file_type)}
                    {' · '}
                    v{doc.version}
                  </span>
                  <strong>{doc.title}</strong>
                  <p>
                    {module ? `${module.title} · ` : ''}
                    {doc.description || 'Open the file to view the content.'}
                  </p>
                </div>
                <div className="portal-row-side" style={{ display: 'grid', gap: 6, justifyItems: 'end' }}>
                  {doc.file_url ? (
                    <a
                      className="portal-button portal-button-secondary"
                      href={doc.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open
                    </a>
                  ) : (
                    <span className="portal-badge">No file</span>
                  )}
                  <span>{formatDay(doc.created_at)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

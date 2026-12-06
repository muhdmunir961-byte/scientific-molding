'use client';

/**
 * Library manager — publish the documents the portal serves.
 *
 * The file is uploaded first and its URL is then attached to the row, so a
 * document that exists in the list always has bytes behind it. A failed upload
 * never creates a dead entry.
 */

import { useCallback, useEffect, useState } from 'react';

import { PORTAL_MODULES } from '@/lib/portal/modules';
import { portalFileUrl } from '@/lib/portal/file-url';

interface Doc {
  id: string;
  kind: string;
  module_slug: string;
  title: string;
  description: string;
  file_url: string;
  file_type: string;
  version: string;
  published: number;
  created_at: string;
}

const KINDS = [
  { value: 'material', label: 'Training material' },
  { value: 'scope', label: 'Scope of work' },
  { value: 'sop', label: 'SOP' },
  { value: 'jobsheet', label: 'Job sheet' },
  { value: 'format', label: 'Format / template' },
] as const;

export default function LibraryManager() {
  const [documents, setDocuments] = useState<Doc[]>([]);
  const [kind, setKind] = useState('material');
  const [moduleSlug, setModuleSlug] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [version, setVersion] = useState('1.0');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: string; text: string } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/portal/documents');
    const body = (await response.json()) as { ok?: boolean; documents?: Doc[]; error?: string };
    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'Could not load documents.' });
      return;
    }
    setDocuments(body.documents ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);

    try {
      let fileUrl = '';
      let fileType = '';

      if (file) {
        const upload = new FormData();
        upload.append('file', file);
        const uploadResponse = await fetch('/api/admin/portal/upload', { method: 'POST', body: upload });
        const uploaded = (await uploadResponse.json()) as { ok?: boolean; url?: string; type?: string; error?: string };

        if (!uploadResponse.ok || !uploaded.ok || !uploaded.url) {
          setNotice({ tone: 'error', text: uploaded.error ?? 'The file could not be uploaded.' });
          setBusy(false);
          return;
        }
        fileUrl = uploaded.url;
        fileType = uploaded.type ?? '';
      }

      const response = await fetch('/api/admin/portal/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          moduleSlug,
          title,
          description,
          version,
          fileUrl,
          fileType,
        }),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok || !body.ok) {
        setNotice({ tone: 'error', text: body.error ?? 'The document was not saved.' });
        setBusy(false);
        return;
      }

      setTitle('');
      setDescription('');
      setFile(null);
      setVersion('1.0');
      setNotice({ tone: 'ok', text: 'Document published.' });
      setBusy(false);
      await load();
    } catch {
      setNotice({ tone: 'error', text: 'Could not reach the server.' });
      setBusy(false);
    }
  }

  async function togglePublish(doc: Doc) {
    const response = await fetch('/api/admin/portal/documents', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: doc.id, published: !doc.published }),
    });
    if (response.ok) await load();
  }

  async function remove(doc: Doc) {
    if (!window.confirm(`Delete "${doc.title}" from the library? The stored file is kept.`)) return;
    const response = await fetch(`/api/admin/portal/documents?id=${encodeURIComponent(doc.id)}`, { method: 'DELETE' });
    if (response.ok) await load();
  }

  return (
    <>
      {notice && <p className="ap-note" data-tone={notice.tone} role="status">{notice.text}</p>}

      <form className="admin-card" onSubmit={add} style={{ marginBottom: 22 }}>
        <h2 className="admin-card-title">Add a document</h2>
        <p className="admin-card-desc" style={{ marginBottom: 16 }}>
          PDF, Excel, Word, PowerPoint, CSV or ZIP up to 20 MB. The file is stored in
          Cloudflare R2, so it survives every redeploy.
        </p>

        <div className="ap-form-grid">
          <div>
            <label className="admin-label" htmlFor="doc-kind">Type</label>
            <select id="doc-kind" className="admin-input" value={kind} onChange={(event) => setKind(event.target.value)}>
              {KINDS.map((entry) => (
                <option key={entry.value} value={entry.value}>{entry.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="admin-label" htmlFor="doc-module">Module</label>
            <select id="doc-module" className="admin-input" value={moduleSlug} onChange={(event) => setModuleSlug(event.target.value)}>
              <option value="">All modules / general</option>
              {PORTAL_MODULES.map((module) => (
                <option key={module.slug} value={module.slug}>{module.title}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="admin-label" htmlFor="doc-version">Version</label>
            <input id="doc-version" className="admin-input" value={version} onChange={(event) => setVersion(event.target.value)} maxLength={20} />
          </div>

          <div className="ap-full">
            <label className="admin-label" htmlFor="doc-title">Title</label>
            <input
              id="doc-title"
              className="admin-input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. M5 — Parameter setting worksheet"
              required
              maxLength={160}
            />
          </div>

          <div className="ap-full">
            <label className="admin-label" htmlFor="doc-description">Description</label>
            <textarea
              id="doc-description"
              className="admin-textarea"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="One or two lines telling the member when to use this file."
              maxLength={600}
            />
          </div>

          <div className="ap-full">
            <label className="admin-label" htmlFor="doc-file">File</label>
            <input
              id="doc-file"
              className="admin-input"
              type="file"
              accept=".pdf,.xlsx,.xls,.docx,.doc,.pptx,.csv,.zip"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <button className="admin-button" type="submit" disabled={busy || title.trim().length < 3}>
            {busy ? 'Publishing…' : 'Publish document'}
          </button>
        </div>
      </form>

      <div className="ap-table-wrap">
        <table className="ap-table">
          <thead>
            <tr>
              <th>Document</th>
              <th>Type</th>
              <th>Module</th>
              <th>File</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {documents.length === 0 && (
              <tr><td colSpan={5} className="ap-empty">No documents yet.</td></tr>
            )}

            {documents.map((doc) => (
              <tr key={doc.id}>
                <td>
                  <div className="ap-name">{doc.title}</div>
                  <div className="ap-email">{doc.description || '—'}</div>
                </td>
                <td>
                  <span className="ap-chip">{doc.kind}</span>
                  <span className="ap-chip">v{doc.version}</span>
                </td>
                <td>{doc.module_slug || 'All'}</td>
                <td>
                  {portalFileUrl(doc.file_url) ? (
                    <a className="ap-button" href={portalFileUrl(doc.file_url)} target="_blank" rel="noopener noreferrer">
                      {doc.file_type || 'open'}
                    </a>
                  ) : (
                    <span className="admin-muted">none</span>
                  )}
                </td>
                <td>
                  <div className="ap-actions">
                    <button type="button" className="ap-button" onClick={() => void togglePublish(doc)}>
                      {doc.published ? 'Unpublish' : 'Publish'}
                    </button>
                    <button type="button" className="ap-button" data-variant="danger" onClick={() => void remove(doc)}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

'use client';

/**
 * Admin — client wall manager.
 *
 * ── Why the warning is the loudest thing on the page ────────────────────
 * Every other field in this panel is reversible: a typo in a heading is a typo.
 * A company name here is a claim that a named business bought training, and a
 * wrong one is a phone call from their legal department. The page says so once,
 * plainly, above the list, rather than hiding it in a help note.
 *
 * ── Why logos are opt-in per row ────────────────────────────────────────
 * A name in type is a fact. A company's mark is a licence. The field exists
 * because some clients will give permission in writing; it is empty for the rest,
 * and the site falls back to our own mark rather than to a blank tile.
 */

import { useCallback, useEffect, useState } from 'react';

import type { ClientRecord } from '@/lib/admin/clients-store';

export default function ClientsManager() {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [saved, setSaved] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/admin/clients');
      const body = (await response.json()) as { ok?: boolean; clients?: ClientRecord[]; error?: string };
      if (!response.ok || !body.ok) {
        setNotice({ tone: 'error', text: body.error ?? 'The list could not be loaded.' });
        return;
      }
      setClients(body.clients ?? []);
      setSaved(body.clients ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = JSON.stringify(clients) !== JSON.stringify(saved);

  const patch = (index: number, next: Partial<ClientRecord>) =>
    setClients((current) => current.map((entry, i) => (i === index ? { ...entry, ...next } : entry)));

  const add = () =>
    setClients((current) => [
      ...current,
      { name: '', sector: '', modules: '', logo: '' },
    ]);

  const remove = (index: number) =>
    setClients((current) => current.filter((_, i) => i !== index));

  const move = (index: number, by: -1 | 1) =>
    setClients((current) => {
      const next = [...current];
      const target = index + by;
      if (target < 0 || target >= next.length) return current;
      const [row] = next.splice(index, 1);
      if (row) next.splice(target, 0, row);
      return next;
    });

  async function save() {
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/clients', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clients }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
        clients?: ClientRecord[];
      };

      if (!response.ok || !body.ok) {
        setNotice({ tone: 'error', text: body.error ?? 'The list was not saved.' });
        return;
      }

      setClients(body.clients ?? []);
      setSaved(body.clients ?? []);
      setNotice({ tone: 'ok', text: body.message ?? 'Saved.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {notice && (
        <p className="ap-note" data-tone={notice.tone} role="status">
          {notice.text}
        </p>
      )}

      <div className="admin-card" style={{ marginTop: 16 }}>
        <h2 className="admin-card-title">A name here is a claim</h2>
        <p className="admin-card-desc" style={{ margin: '6px 0 0', maxWidth: '70ch' }}>
          Only add a company you can evidence — a signed proposal, an invoice, or a
          participant list. An invented client wall is the fastest way to lose the
          credibility the section exists to build, and naming a business without
          permission is a trademark and privacy problem, not just a copy one.
        </p>
        <p className="admin-card-desc" style={{ margin: '8px 0 0', maxWidth: '70ch' }}>
          <strong>Logo</strong> stays empty unless the client has given written
          permission to display their mark. The site shows our own mark beside the
          name until then, which is deliberate: a name is a fact, a logo is a licence.
        </p>
      </div>

      {loading && <p className="ap-note" style={{ marginTop: 14 }}>Loading…</p>}

      {!loading && clients.length === 0 && (
        <p className="ap-note" style={{ marginTop: 14 }} data-tone="ok">
          No companies yet — the client wall does not appear on the site until one is added.
        </p>
      )}

      {clients.length > 0 && (
        <div className="admin-card" style={{ marginTop: 14 }}>
          <div style={{ display: 'grid', gap: 10 }}>
            {clients.map((client, index) => (
              <div
                key={index}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.2fr) auto',
                  gap: 8,
                  alignItems: 'end',
                  padding: '10px 0',
                  borderTop: index === 0 ? '0' : '1px solid var(--ds-neutral-100)',
                }}
              >
                <label style={{ fontSize: '0.6875rem', display: 'grid', gap: 3 }}>
                  Company
                  <input
                    className="admin-input"
                    value={client.name}
                    placeholder="Syarikat ABC Sdn Bhd"
                    onChange={(event) => patch(index, { name: event.target.value })}
                    style={{ fontSize: '0.75rem' }}
                  />
                </label>

                <label style={{ fontSize: '0.6875rem', display: 'grid', gap: 3 }}>
                  Sector
                  <input
                    className="admin-input"
                    value={client.sector}
                    placeholder="Automotive"
                    onChange={(event) => patch(index, { sector: event.target.value })}
                    style={{ fontSize: '0.75rem' }}
                  />
                </label>

                <label style={{ fontSize: '0.6875rem', display: 'grid', gap: 3 }}>
                  Modules
                  <input
                    className="admin-input"
                    value={client.modules}
                    placeholder="Fundamentals"
                    onChange={(event) => patch(index, { modules: event.target.value })}
                    style={{ fontSize: '0.75rem' }}
                  />
                </label>

                <label style={{ fontSize: '0.6875rem', display: 'grid', gap: 3 }}>
                  Logo URL
                  <input
                    className="admin-input"
                    value={client.logo}
                    placeholder="empty = our mark"
                    onChange={(event) => patch(index, { logo: event.target.value })}
                    style={{ fontSize: '0.75rem' }}
                  />
                </label>

                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="ap-button"
                    aria-label={`Move ${client.name || 'company'} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="ap-button"
                    aria-label={`Move ${client.name || 'company'} down`}
                    disabled={index === clients.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="ap-button"
                    aria-label={`Remove ${client.name || 'company'}`}
                    onClick={() => remove(index)}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
        <button type="button" className="ap-button" onClick={add} disabled={clients.length >= 60}>
          + Add a company
        </button>
        <button
          type="button"
          className="ap-button"
          data-variant="primary"
          onClick={() => void save()}
          disabled={!dirty || saving}
        >
          {saving ? 'Saving…' : dirty ? 'Save and publish' : 'Saved'}
        </button>
        {dirty && (
          <button type="button" className="ap-button" onClick={() => setClients(saved)} disabled={saving}>
            Discard changes
          </button>
        )}
      </div>

      <p className="admin-muted" style={{ fontSize: '0.6875rem', marginTop: 12, maxWidth: '70ch' }}>
        Saving commits <code>content/clients.json</code> and redeploys the site.
        Rows with no company name are dropped on save.
      </p>
    </>
  );
}

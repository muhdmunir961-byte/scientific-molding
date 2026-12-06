'use client';

/**
 * Portal members — approval, roles, access windows and one-time codes.
 *
 * The list is fetched rather than server-rendered so that an approval updates
 * the row in place. Reloading the page after every decision would lose the
 * operator's place in a queue of thirty sign-ups.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

interface Member {
  id: string;
  email: string;
  name: string;
  picture: string;
  role: string;
  status: string;
  organisation: string;
  note: string;
  access_start: string | null;
  access_end: string | null;
  created_at: string;
  approved_at: string | null;
  last_login_at: string | null;
}

interface Counts {
  total: number;
  pending: number;
  approved: number;
  suspended: number;
}

const FILTERS = ['all', 'pending', 'approved', 'suspended', 'rejected'] as const;
type Filter = (typeof FILTERS)[number];

function statusTone(status: string): string {
  if (status === 'approved') return 'green';
  if (status === 'pending') return 'orange';
  if (status === 'rejected') return 'red';
  return 'default';
}

function day(value: string | null): string {
  return value ? value.slice(0, 10) : '';
}

export default function MembersManager() {
  const [members, setMembers] = useState<Member[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<{ tone: string; text: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState('member');
  const [draft, setDraft] = useState<Partial<Member>>({});

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/portal/members');
    const body = (await response.json()) as { ok?: boolean; users?: Member[]; counts?: Counts; error?: string };
    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'Could not load members.' });
      return;
    }
    setMembers(body.users ?? []);
    setCounts(body.counts ?? null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return members.filter((member) => {
      if (filter !== 'all' && member.status !== filter) return false;
      if (!needle) return true;
      return (
        member.email.toLowerCase().includes(needle) ||
        member.name.toLowerCase().includes(needle) ||
        member.organisation.toLowerCase().includes(needle)
      );
    });
  }, [members, filter, query]);

  async function patch(member: Member, changes: Record<string, unknown>, label: string) {
    setBusy(`${member.id}:${label}`);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/portal/members', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: member.id, ...changes }),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !body.ok) {
        setNotice({ tone: 'error', text: body.error ?? 'The change was not saved.' });
        return;
      }
      setNotice({ tone: 'ok', text: `${member.email}: ${label}.` });
      await load();
    } finally {
      setBusy('');
    }
  }

  /**
   * Add an address to the list.
   *
   * This is the only way an account exists that Google did not create, and it is
   * how the owner's own address gets in — you cannot approve a row that is not
   * there yet. The row is created approved, because an address typed
   * deliberately is not a stranger who wandered in.
   */
  async function addMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy('add');
    setNotice(null);

    try {
      const response = await fetch('/api/admin/portal/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newEmail, role: newRole, status: 'approved' }),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok || !body.ok) {
        setNotice({ tone: 'error', text: body.error ?? 'The member could not be added.' });
        return;
      }

      setNotice({ tone: 'ok', text: `${newEmail.trim().toLowerCase()} added as ${newRole}. They can sign in with Google now.` });
      setNewEmail('');
      setNewRole('member');
      setAdding(false);
      await load();
    } finally {
      setBusy('');
    }
  }

  async function remove(member: Member) {
    if (!window.confirm(`Delete ${member.email} and everything they posted? This cannot be undone.`)) return;
    setBusy(`${member.id}:delete`);
    try {
      const response = await fetch(`/api/admin/portal/members?id=${encodeURIComponent(member.id)}`, { method: 'DELETE' });
      const body = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !body.ok) {
        setNotice({ tone: 'error', text: body.error ?? 'The member could not be deleted.' });
        return;
      }
      setNotice({ tone: 'ok', text: `${member.email} was removed.` });
      setExpanded(null);
      await load();
    } finally {
      setBusy('');
    }
  }

  function openRow(member: Member) {
    if (expanded === member.id) {
      setExpanded(null);
      return;
    }
    setExpanded(member.id);
    setDraft({
      role: member.role,
      organisation: member.organisation,
      note: member.note,
      access_start: member.access_start,
      access_end: member.access_end,
    });
  }

  return (
    <>
      {notice && (
        <p className="ap-note" data-tone={notice.tone} role="status">{notice.text}</p>
      )}

      {/*
        * The only way to create an account Google did not. Without this the owner
        * cannot get into their own portal: their row does not exist until they
        * add it.
        */}
      <div className="admin-card" style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 className="admin-card-title" style={{ margin: 0 }}>Add an email</h2>
          <button
            type="button"
            className="ap-button"
            style={{ marginLeft: 'auto' }}
            onClick={() => setAdding((open) => !open)}
          >
            {adding ? 'Close' : 'Add'}
          </button>
        </div>

        {adding && (
          <form onSubmit={addMember} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            <input
              className="admin-input"
              type="email"
              required
              placeholder="name@company.com"
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              style={{ flex: '1 1 260px' }}
            />
            <select
              className="admin-input"
              value={newRole}
              onChange={(event) => setNewRole(event.target.value)}
              style={{ flex: '0 0 150px' }}
            >
              <option value="member">Member</option>
              <option value="trainer">Trainer</option>
              <option value="admin">Portal admin</option>
              <option value="owner">Owner</option>
            </select>
            <button type="submit" className="ap-button" data-variant="primary" disabled={busy === 'add' || !newEmail.trim()}>
              {busy === 'add' ? 'Adding…' : 'Add member'}
            </button>
          </form>
        )}

        <p className="admin-card-desc" style={{ margin: '10px 0 0' }}>
          Sign-in is Google only. An address added here can sign in immediately;
          one that arrives by itself waits in <strong>pending</strong> until you approve it.
        </p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '18px 0' }}>
        {FILTERS.map((entry) => (
          <button
            key={entry}
            type="button"
            className="ap-button"
            data-variant={filter === entry ? 'primary' : undefined}
            onClick={() => setFilter(entry)}
          >
            {entry === 'all' ? 'All' : entry}
            {counts && entry !== 'all' ? ` (${counts[entry as keyof Counts] ?? 0})` : ''}
            {entry === 'all' && counts ? ` (${counts.total})` : ''}
          </button>
        ))}

        <input
          className="admin-input"
          style={{ marginLeft: 'auto', maxWidth: 260 }}
          placeholder="Search name, email or company"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="ap-table-wrap">
        <table className="ap-table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Status</th>
              <th>Access</th>
              <th>Signed up</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={5} className="ap-empty">
                  No members match this view.
                </td>
              </tr>
            )}

            {visible.map((member) => {
              const isOpen = expanded === member.id;
              const rowBusy = busy.startsWith(`${member.id}:`);

              return (
                <tr key={member.id} data-expanded={isOpen}>
                  <td>
                    <div className="ap-name">{member.name || member.email}</div>
                    <div className="ap-email">{member.email}</div>
                    {member.organisation && <div className="ap-email">{member.organisation}</div>}
                  </td>
                  <td>
                    <span className="ap-chip" data-tone={statusTone(member.status)}>{member.status}</span>
                    <span className="ap-chip">{member.role}</span>
                  </td>
                  <td>
                    <div style={{ fontSize: '0.75rem', lineHeight: 1.5 }}>
                      {member.access_start || member.access_end ? (
                        <>
                          {day(member.access_start) || 'open'} → {day(member.access_end) || 'no end'}
                        </>
                      ) : (
                        <span className="admin-muted">No window set</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '0.75rem' }}>{member.created_at.slice(0, 10)}</div>
                    <div className="ap-email">
                      {member.last_login_at ? `last ${member.last_login_at.slice(0, 10)}` : 'never signed in'}
                    </div>
                  </td>
                  <td>
                    <div className="ap-actions">
                      {member.status !== 'approved' && (
                        <button
                          type="button"
                          className="ap-button"
                          data-variant="primary"
                          disabled={rowBusy}
                          onClick={() => void patch(member, { status: 'approved' }, 'approved')}
                        >
                          Approve
                        </button>
                      )}
                      {member.status === 'pending' && (
                        <button
                          type="button"
                          className="ap-button"
                          disabled={rowBusy}
                          onClick={() => void patch(member, { status: 'rejected' }, 'rejected')}
                        >
                          Reject
                        </button>
                      )}
                      {member.status === 'approved' && (
                        <button
                          type="button"
                          className="ap-button"
                          disabled={rowBusy}
                          onClick={() => void patch(member, { status: 'suspended' }, 'suspended')}
                        >
                          Suspend
                        </button>
                      )}
                      <button type="button" className="ap-button" onClick={() => openRow(member)}>
                        {isOpen ? 'Close' : 'Manage'}
                      </button>
                    </div>

                    {isOpen && (
                      <div className="ap-detail">
                        <div>
                          <label htmlFor={`role-${member.id}`}>Role</label>
                          <select
                            id={`role-${member.id}`}
                            value={String(draft.role ?? member.role)}
                            onChange={(event) => setDraft((current) => ({ ...current, role: event.target.value }))}
                          >
                            <option value="member">Member</option>
                            <option value="trainer">Trainer</option>
                            <option value="admin">Portal admin</option>
                            <option value="owner">Owner</option>
                          </select>
                        </div>

                        <div>
                          <label htmlFor={`org-${member.id}`}>Organisation</label>
                          <input
                            id={`org-${member.id}`}
                            value={String(draft.organisation ?? '')}
                            onChange={(event) => setDraft((current) => ({ ...current, organisation: event.target.value }))}
                          />
                        </div>

                        <div>
                          <label htmlFor={`start-${member.id}`}>Access from</label>
                          <input
                            id={`start-${member.id}`}
                            type="date"
                            value={day((draft.access_start as string | null) ?? null)}
                            onChange={(event) => setDraft((current) => ({ ...current, access_start: event.target.value || null }))}
                          />
                        </div>

                        <div>
                          <label htmlFor={`end-${member.id}`}>Access until</label>
                          <input
                            id={`end-${member.id}`}
                            type="date"
                            value={day((draft.access_end as string | null) ?? null)}
                            onChange={(event) => setDraft((current) => ({ ...current, access_end: event.target.value || null }))}
                          />
                        </div>

                        <div className="ap-full">
                          <label htmlFor={`note-${member.id}`}>Note (shown to the member)</label>
                          <textarea
                            id={`note-${member.id}`}
                            value={String(draft.note ?? '')}
                            onChange={(event) => setDraft((current) => ({ ...current, note: event.target.value }))}
                            placeholder="e.g. M1–M4 purchased, invoice paid 3 March."
                          />
                        </div>

                        <div className="ap-full ap-actions">
                          <button
                            type="button"
                            className="ap-button"
                            data-variant="primary"
                            disabled={rowBusy}
                            onClick={() =>
                              void patch(
                                member,
                                {
                                  role: draft.role,
                                  organisation: draft.organisation,
                                  note: draft.note,
                                  accessStart: draft.access_start ?? null,
                                  accessEnd: draft.access_end ?? null,
                                },
                                'details saved',
                              )
                            }
                          >
                            Save details
                          </button>

                          <button
                            type="button"
                            className="ap-button"
                            disabled={rowBusy}
                            onClick={() =>
                              void patch(
                                member,
                                {
                                  accessStart: new Date().toISOString().slice(0, 10),
                                  accessEnd: '',
                                  status: 'approved',
                                },
                                'access opened',
                              )
                            }
                          >
                            Open access now
                          </button>

                          <button
                            type="button"
                            className="ap-button"
                            data-variant="danger"
                            disabled={rowBusy}
                            onClick={() => void remove(member)}
                          >
                            Delete member
                          </button>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="admin-hint" style={{ marginTop: 14 }}>
        New Google sign-ups arrive as <strong>pending</strong>. Approving without dates
        gives immediate, permanent access; set an end date when access is sold for a
        fixed window.
      </p>
    </>
  );
}

'use client';

/**
 * Jobs manager — publish roles to the member portal.
 *
 * Jobs are intentionally short records: the portal links out to the employer
 * rather than hosting an application form, so there is no personal data to
 * protect and no application inbox to maintain.
 */

import { useCallback, useEffect, useState } from 'react';

import { PORTAL_MODULES } from '@/lib/portal/modules';

interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  employment_type: string;
  description: string;
  apply_url: string;
  contact_email: string;
  module_slug: string;
  status: string;
  closes_at: string | null;
  created_at: string;
}

export default function JobsManager() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [form, setForm] = useState({
    title: '',
    company: '',
    location: '',
    employmentType: 'Full-time',
    description: '',
    applyUrl: '',
    contactEmail: '',
    moduleSlug: '',
    closesAt: '',
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: string; text: string } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/portal/jobs');
    const body = (await response.json()) as { ok?: boolean; jobs?: Job[]; error?: string };
    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'Could not load jobs.' });
      return;
    }
    setJobs(body.jobs ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);

    const response = await fetch('/api/admin/portal/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const body = (await response.json()) as { ok?: boolean; error?: string };

    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'The job was not saved.' });
      setBusy(false);
      return;
    }

    setForm({
      title: '', company: '', location: '', employmentType: 'Full-time',
      description: '', applyUrl: '', contactEmail: '', moduleSlug: '', closesAt: '',
    });
    setNotice({ tone: 'ok', text: 'Job published to the portal.' });
    setBusy(false);
    await load();
  }

  async function setStatus(job: Job, status: 'open' | 'closed') {
    await fetch('/api/admin/portal/jobs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: job.id, status }),
    });
    await load();
  }

  async function remove(job: Job) {
    if (!window.confirm(`Delete "${job.title}"?`)) return;
    await fetch(`/api/admin/portal/jobs?id=${encodeURIComponent(job.id)}`, { method: 'DELETE' });
    await load();
  }

  return (
    <>
      {notice && <p className="ap-note" data-tone={notice.tone} role="status">{notice.text}</p>}

      <form className="admin-card" onSubmit={add} style={{ marginBottom: 22 }}>
        <h2 className="admin-card-title">Post a role</h2>

        <div className="ap-form-grid">
          <div>
            <label className="admin-label" htmlFor="job-title">Title</label>
            <input id="job-title" className="admin-input" required value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </div>
          <div>
            <label className="admin-label" htmlFor="job-company">Company</label>
            <input id="job-company" className="admin-input" value={form.company}
              onChange={(event) => setForm({ ...form, company: event.target.value })} />
          </div>
          <div>
            <label className="admin-label" htmlFor="job-location">Location</label>
            <input id="job-location" className="admin-input" value={form.location}
              onChange={(event) => setForm({ ...form, location: event.target.value })} />
          </div>
          <div>
            <label className="admin-label" htmlFor="job-type">Employment type</label>
            <select id="job-type" className="admin-input" value={form.employmentType}
              onChange={(event) => setForm({ ...form, employmentType: event.target.value })}>
              <option>Full-time</option>
              <option>Contract</option>
              <option>Internship</option>
              <option>Part-time</option>
            </select>
          </div>
          <div>
            <label className="admin-label" htmlFor="job-module">Relevant module</label>
            <select id="job-module" className="admin-input" value={form.moduleSlug}
              onChange={(event) => setForm({ ...form, moduleSlug: event.target.value })}>
              <option value="">Any</option>
              {PORTAL_MODULES.map((module) => (
                <option key={module.slug} value={module.slug}>{module.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="admin-label" htmlFor="job-closes">Closes on</label>
            <input id="job-closes" type="date" className="admin-input" value={form.closesAt}
              onChange={(event) => setForm({ ...form, closesAt: event.target.value })} />
          </div>
          <div>
            <label className="admin-label" htmlFor="job-url">Application URL</label>
            <input id="job-url" type="url" className="admin-input" value={form.applyUrl}
              placeholder="https://…"
              onChange={(event) => setForm({ ...form, applyUrl: event.target.value })} />
          </div>
          <div>
            <label className="admin-label" htmlFor="job-email">Or contact email</label>
            <input id="job-email" type="email" className="admin-input" value={form.contactEmail}
              onChange={(event) => setForm({ ...form, contactEmail: event.target.value })} />
          </div>
          <div className="ap-full">
            <label className="admin-label" htmlFor="job-description">Description</label>
            <textarea id="job-description" className="admin-textarea" value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Responsibilities, experience required, shift, salary if disclosed." />
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <button className="admin-button" type="submit" disabled={busy || form.title.trim().length < 3}>
            {busy ? 'Publishing…' : 'Publish job'}
          </button>
        </div>
      </form>

      <div className="ap-table-wrap">
        <table className="ap-table">
          <thead>
            <tr>
              <th>Role</th>
              <th>Company</th>
              <th>Status</th>
              <th>Posted</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {jobs.length === 0 && <tr><td colSpan={5} className="ap-empty">No jobs yet.</td></tr>}
            {jobs.map((job) => (
              <tr key={job.id}>
                <td>
                  <div className="ap-name">{job.title}</div>
                  <div className="ap-email">{[job.location, job.employment_type].filter(Boolean).join(' · ')}</div>
                </td>
                <td>{job.company || '—'}</td>
                <td>
                  <span className="ap-chip" data-tone={job.status === 'open' ? 'green' : 'default'}>{job.status}</span>
                </td>
                <td>{job.created_at.slice(0, 10)}</td>
                <td>
                  <div className="ap-actions">
                    <button type="button" className="ap-button" onClick={() => void setStatus(job, job.status === 'open' ? 'closed' : 'open')}>
                      {job.status === 'open' ? 'Close' : 'Reopen'}
                    </button>
                    <button type="button" className="ap-button" data-variant="danger" onClick={() => void remove(job)}>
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

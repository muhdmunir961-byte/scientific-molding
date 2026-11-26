import Link from 'next/link';

import { currentAccess } from '@/lib/portal/guard';
import { formatDay } from '@/lib/portal/format';
import { PORTAL_MODULES } from '@/lib/portal/modules';
import {
  listAttempts,
  listDocuments,
  listJobs,
  listPosts,
  listQuizzes,
  listSubmissionsForUser,
} from '@/lib/portal/content';
import { accessMessage, formatDate } from '@/lib/portal/users';

export const dynamic = 'force-dynamic';

/**
 * Portal dashboard.
 *
 * The page answers three questions in order: is my access in order, what do I
 * have to work with, and what is new. Everything is read on the server in
 * parallel — the portal is a handful of small queries, and a member should not
 * watch six spinners for them.
 */
export default async function PortalDashboard() {
  const access = await currentAccess();
  if (!access) return null; // the layout redirects; this keeps types honest

  const { user } = access;

  const [documents, quizzes, posts, jobs, submissions, attempts] = await Promise.all([
    listDocuments(),
    listQuizzes(),
    listPosts(4),
    listJobs(),
    listSubmissionsForUser(user.id),
    listAttempts(user.id),
  ]);

  const bestBySlug = new Map(quizAttempts(attempts));
  const firstName = user.name.split(/\s+/)[0] || 'there';
  const pendingReviews = submissions.filter((entry) => entry.status === 'submitted').length;
  const approved = submissions.filter((entry) => entry.status === 'approved').length;

  return (
    <>
      <p className="portal-eyebrow">Member dashboard</p>
      <h1 className="portal-title">Welcome back, {firstName}.</h1>
      <p className="portal-lead">
        Your seven modules, the documents that go with them, and the practical work
        you have submitted — in one place.
      </p>

      <div className="portal-access-strip">
        <strong>Access active</strong>
        <span>
          {user.access_end
            ? `Until ${formatDate(user.access_end)}`
            : 'No end date set'}
          {' · '}
          {user.role === 'member' ? 'Member' : user.role}
          {' · '}
          {accessMessage(user, access.state)}
        </span>
        <Link href="/portal/profile" className="portal-button portal-button-secondary" style={{ marginLeft: 'auto' }}>
          Account details
        </Link>
      </div>

      <div className="portal-stat-row">
        <div className="portal-stat">
          <strong>{PORTAL_MODULES.length}</strong>
          <span>Training modules</span>
        </div>
        <div className="portal-stat">
          <strong>{documents.length}</strong>
          <span>Library documents</span>
        </div>
        <div className="portal-stat">
          <strong>{bestBySlug.size}/{quizzes.length}</strong>
          <span>Quizzes attempted</span>
        </div>
        <div className="portal-stat">
          <strong>{approved}</strong>
          <span>Work approved</span>
        </div>
      </div>

      <section className="portal-section" style={{ marginTop: 0 }}>
        <div className="portal-section-head">
          <h2>Your modules</h2>
          <Link href="/portal/modules">See all →</Link>
        </div>

        <div className="portal-module-list">
          {PORTAL_MODULES.slice(0, 3).map((module, index) => {
            const docs = documents.filter((doc) => doc.module_slug === module.slug).length;
            const best = bestBySlug.get(module.slug);

            return (
              <Link key={module.slug} className="portal-module" href={`/portal/modules/${module.slug}`}>
                <span className="portal-module-index">{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <h3>{module.title}</h3>
                  <p>{module.tagline}</p>
                </div>
                <div className="portal-module-meta">
                  <span className="portal-badge">{module.days} days · {module.level}</span>
                  {best ? (
                    <span className="portal-badge" data-tone={best.passed ? 'green' : 'orange'}>
                      Quiz {best.score}%
                    </span>
                  ) : (
                    <span className="portal-badge">{docs} files</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="portal-grid portal-grid-2 portal-section">
        <section>
          <div className="portal-section-head">
            <h2>Latest in the library</h2>
            <Link href="/portal/library">Open library →</Link>
          </div>

          {documents.length === 0 ? (
            <p className="portal-empty">No documents have been published yet.</p>
          ) : (
            <div className="portal-rows">
              {documents.slice(0, 4).map((doc) => (
                <a
                  key={doc.id}
                  className="portal-row"
                  href={doc.file_url || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div className="portal-row-main">
                    <span className="portal-doc-kind">{doc.kind} · {doc.file_type || 'file'}</span>
                    <strong>{doc.title}</strong>
                    <p>{doc.description || 'Training material'}</p>
                  </div>
                  <span className="portal-row-side">{formatDay(doc.created_at)}</span>
                </a>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="portal-section-head">
            <h2>Forum activity</h2>
            <Link href="/portal/forum">Open forum →</Link>
          </div>

          {posts.length === 0 ? (
            <p className="portal-empty">No discussions yet. Ask the first question.</p>
          ) : (
            <div className="portal-rows">
              {posts.map((post) => (
                <Link
                  key={post.id}
                  className="portal-row"
                  href={`/portal/forum/${post.id}`}
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div className="portal-row-main">
                    <strong>{post.title}</strong>
                    <p>
                      {post.author_name || 'Member'}
                      {' · '}
                      {post.reply_count ?? 0} {(post.reply_count ?? 0) === 1 ? 'reply' : 'replies'}
                    </p>
                  </div>
                  <span className="portal-row-side">{formatDay(post.created_at)}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="portal-grid portal-grid-2 portal-section">
        <section>
          <div className="portal-section-head">
            <h2>Your practical work</h2>
            <Link href="/portal/profile">View all →</Link>
          </div>

          {submissions.length === 0 ? (
            <p className="portal-empty">
              Nothing submitted yet. Open a module to send in a job sheet.
            </p>
          ) : (
            <div className="portal-rows">
              {submissions.slice(0, 3).map((entry) => (
                <div key={entry.id} className="portal-row">
                  <div className="portal-row-main">
                    <strong>{entry.title}</strong>
                    <p>{entry.notes ? entry.notes.slice(0, 90) : 'Attached file'}</p>
                  </div>
                  <span className="portal-row-side">
                    <span className="portal-badge" data-tone={statusTone(entry.status)}>
                      {entry.status}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
          {pendingReviews > 0 && (
            <p className="portal-small portal-muted" style={{ marginTop: 10 }}>
              {pendingReviews} submission{pendingReviews === 1 ? '' : 's'} waiting for review.
            </p>
          )}
        </section>

        <section>
          <div className="portal-section-head">
            <h2>Open opportunities</h2>
            <Link href="/portal/jobs">All jobs →</Link>
          </div>

          {jobs.length === 0 ? (
            <p className="portal-empty">No roles are open right now.</p>
          ) : (
            <div className="portal-rows">
              {jobs.slice(0, 3).map((job) => (
                <div key={job.id} className="portal-row">
                  <div className="portal-row-main">
                    <strong>{job.title}</strong>
                    <p>{[job.company, job.location, job.employment_type].filter(Boolean).join(' · ')}</p>
                  </div>
                  <span className="portal-row-side">{formatDay(job.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

/** Reduce attempts to the best score per module slug. */
function quizAttempts(
  attempts: { slug: string; score: number; passed: number }[],
): [string, { score: number; passed: number }][] {
  const map = new Map<string, { score: number; passed: number }>();
  for (const attempt of attempts) {
    const current = map.get(attempt.slug);
    if (!current || attempt.score > current.score) {
      map.set(attempt.slug, { score: attempt.score, passed: attempt.passed });
    }
  }
  return [...map.entries()];
}

/** Badge tone for a submission status. */
function statusTone(status: string): string {
  if (status === 'approved') return 'green';
  if (status === 'rejected') return 'red';
  if (status === 'reviewed') return 'orange';
  return 'default';
}


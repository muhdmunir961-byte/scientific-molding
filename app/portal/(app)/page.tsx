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
import {
  completedLessonKeys,
  moduleProgress,
  nextAction,
  nextModule,
  overallPercent,
} from '@/lib/portal/progress';
import { accessMessage, formatDate } from '@/lib/portal/users';

export const dynamic = 'force-dynamic';

/** Days from today to an ISO date, or null when there is no end date. */
function daysLeft(end: string | null): number | null {
  if (!end) return null;
  const diff = new Date(`${end.slice(0, 10)}T23:59:59Z`).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / 864e5));
}

/**
 * Member dashboard.
 *
 * ── Why this leads with progress, not counts ────────────────────────────
 * A paid portal has to answer "where am I?" before "how much content is
 * there?". The hero carries the pathway percentage and the next unfinished
 * module; the counts sit underneath as context.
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

  const progress = await moduleProgress(user.id, attempts);
  const percent = overallPercent(progress);
  /*
   * The next actionable place, not just the next module.
   *
   * "Continue module" landed the member on a syllabus and left them to work out
   * where they were — the point in a seven-module course where people stop. The
   * dashboard now links straight at the next unfinished lesson.
   */
  const action = nextAction(progress, await completedLessonKeys(user.id));
  const next = nextModule(progress);
  const remaining = daysLeft(user.access_end);

  const completed = progress.filter((entry) => entry.status === 'completed').length;
  const docsOpened = progress.reduce((sum, entry) => sum + entry.docsViewed, 0);
  const quizzesPassed = progress.filter((entry) => entry.quizPassed).length;
  const approved = submissions.filter((entry) => entry.status === 'approved').length;

  const firstName = user.name.split(/\s+/)[0] || 'there';

  return (
    <>
      <section className="portal-hero">
        <p className="portal-eyebrow" style={{ color: '#ffc93c' }}>
          {next ? 'Your next step' : 'Pathway complete'}
        </p>
        <h1>Welcome back, {firstName}.</h1>

        {/*
          * The hero is a resume card, not a greeting.
          *
          * It used to say "X is your next unfinished module" and offer a button
          * to the module page — a syllabus, not a step. A member who has read
          * three of four lessons wants the fourth one, so the card names the
          * lesson, says where it sits, and links straight to it.
          */}
        {action ? (
          <Link className="portal-resume" href={action.href}>
            <span className="portal-resume-kind">
              {action.kind === 'lesson'
                ? action.title.startsWith('Task ')
                  ? 'Next task'
                  : 'Next lesson'
                : action.kind === 'quiz'
                  ? 'Next'
                  : 'Review'}
            </span>
            <strong className="portal-resume-title">{action.title}</strong>
            <span className="portal-resume-meta">
              {action.module.title} · {action.detail}
              {action.minutes > 0 ? ` · ${action.minutes} min` : ''}
            </span>
            <span className="portal-resume-go" aria-hidden="true">→</span>
          </Link>
        ) : (
          <p>All seven modules are complete. Your record and submissions are below.</p>
        )}

        <div className="portal-progress" style={{ marginTop: 22, maxWidth: 560 }}>
          <div className="portal-progress-label">
            <span>Pathway progress</span>
            <strong>{percent}%</strong>
          </div>
          <div className="portal-progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="portal-progress-fill" style={{ width: `${Math.max(2, percent)}%` }} />
          </div>
        </div>

        <div className="portal-hero-meta">
          <span className="portal-badge">{completed} of {PORTAL_MODULES.length} modules complete</span>
          <span className="portal-badge">
            {remaining === null ? 'No end date' : `${remaining} days of access left`}
          </span>
          <span className="portal-badge">{accessMessage(user, access.state)}</span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 22 }}>
          {next ? (
            <Link className="portal-button portal-button-secondary" href={`/portal/modules/${next.slug}`}>
              Module overview
            </Link>
          ) : (
            <Link className="portal-button" href="/portal/profile">View your record →</Link>
          )}
          <Link className="portal-button portal-button-secondary" href="/portal/tools/clamp-force">
            Clamp force calculator
          </Link>
        </div>
      </section>

      <div className="portal-stat-row">
        <div className="portal-stat">
          <strong>{completed}/{PORTAL_MODULES.length}</strong>
          <span>Modules completed</span>
        </div>
        <div className="portal-stat">
          <strong>{docsOpened}/{documents.length}</strong>
          <span>Documents opened</span>
        </div>
        <div className="portal-stat">
          <strong>{quizzesPassed}/{quizzes.length}</strong>
          <span>Quizzes passed</span>
        </div>
        <div className="portal-stat">
          <strong>{approved}</strong>
          <span>Work approved</span>
        </div>
      </div>

      <section className="portal-section" style={{ marginTop: 0 }}>
        <div className="portal-section-head">
          <h2>Your pathway</h2>
          <Link href="/portal/modules">All modules →</Link>
        </div>

        <div className="portal-module-list">
          {PORTAL_MODULES.map((module, index) => {
            const state = progress.find((entry) => entry.slug === module.slug);
            const value = state?.percent ?? 0;

            return (
              <Link
                key={module.slug}
                className="portal-module"
                href={`/portal/modules/${module.slug}`}
                data-state={state?.status ?? 'not_started'}
              >
                <span className="portal-module-index">{String(index + 1).padStart(2, '0')}</span>
                <div style={{ minWidth: 0 }}>
                  <h3>{module.title}</h3>
                  <p>{module.tagline}</p>
                  <div className="portal-progress portal-module-progress">
                    <div className="portal-progress-track">
                      <div className="portal-progress-fill" style={{ width: `${Math.max(2, value)}%` }} />
                    </div>
                    <div className="portal-progress-label">
                      <span>
                        {module.slug === 'm1-fundamental'
                          ? `${state?.lessonsDone ?? 0} of ${state?.lessonsTotal ?? 0} learning items`
                          : `${state?.lessonsDone ?? 0} of ${state?.lessonsTotal ?? 0} lessons`}
                        {' · '}{state?.docsViewed ?? 0}/{state?.docsTotal ?? 0} files
                      </span>
                      <span>{state?.quizPassed ? 'Quiz passed' : 'Quiz pending'}</span>
                    </div>
                  </div>
                </div>
                <div className="portal-module-meta">
                  <span className="portal-badge" data-tone={state?.status === 'completed' ? 'green' : state?.status === 'in_progress' ? 'orange' : undefined}>
                    {value}%
                  </span>
                  <span className="portal-badge">{module.days} days</span>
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
                <Link
                  key={doc.id}
                  className="portal-row"
                  href={`/portal/documents/${doc.id}`}
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div className="portal-row-main">
                    <span className="portal-doc-kind">{doc.kind} · {doc.file_type || 'file'}</span>
                    <strong>{doc.title}</strong>
                    <p>{doc.description || 'Training material'}</p>
                  </div>
                  <span className="portal-row-side">{formatDay(doc.created_at)}</span>
                </Link>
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

      <p className="portal-small portal-muted" style={{ marginTop: 26 }}>
        Access until {formatDate(user.access_end)} · signed in as {user.email}
      </p>
    </>
  );
}

/** Badge tone for a submission status. */
function statusTone(status: string): string {
  if (status === 'approved') return 'green';
  if (status === 'rejected') return 'red';
  if (status === 'reviewed') return 'orange';
  return 'default';
}

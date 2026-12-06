import Link from 'next/link';

import { listAttempts, listSubmissionsForUser } from '@/lib/portal/content';
import { formatDateTime, initials } from '@/lib/portal/format';
import { currentAccess } from '@/lib/portal/guard';
import { portalFileUrl } from '@/lib/portal/file-url';
import { moduleProgress, overallPercent } from '@/lib/portal/progress';
import { formatDate } from '@/lib/portal/users';

export const dynamic = 'force-dynamic';

/** Account details, access window and a member's own record. */
export default async function ProfilePage() {
  const access = await currentAccess();
  if (!access) return null;

  const { user } = access;
  const [submissions, attempts] = await Promise.all([
    listSubmissionsForUser(user.id),
    listAttempts(user.id),
  ]);

  const progress = await moduleProgress(user.id, attempts);
  const percent = overallPercent(progress);
  const completedModules = progress.filter((entry) => entry.status === 'completed');
  const passed = attempts.filter((attempt) => attempt.passed).length;
  const certificateReady = completedModules.length === progress.length && progress.length > 0;

  return (
    <>
      <p className="portal-eyebrow">Your account</p>
      <h1 className="portal-title">Profile</h1>
      <p className="portal-lead">
        The details the trainer holds for you, your access window, and everything you
        have submitted or completed.
      </p>

      <div className="portal-card" style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
        {user.picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="portal-avatar" src={user.picture} alt="" width={56} height={56} style={{ width: 56, height: 56 }} />
        ) : (
          <span className="portal-avatar-fallback" aria-hidden="true" style={{ width: 56, height: 56, fontSize: 18 }}>
            {initials(user.name || user.email)}
          </span>
        )}

        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-poppins)', fontSize: 18, letterSpacing: '-0.01em' }}>
            {user.name || user.email}
          </div>
          <div className="portal-small portal-muted">{user.email}</div>
          {user.organisation && <div className="portal-small portal-muted">{user.organisation}</div>}
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="portal-badge" data-tone="dark" style={{ textTransform: 'capitalize' }}>{user.role}</span>
          <span className="portal-badge" data-tone="green">Access active</span>
        </div>
      </div>

      <dl
        className="portal-card portal-small"
        style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '10px 24px', marginTop: 16 }}
      >
        <dt className="portal-muted">Access from</dt>
        <dd style={{ margin: 0 }}>{formatDate(user.access_start)}</dd>

        <dt className="portal-muted">Access until</dt>
        <dd style={{ margin: 0 }}>{user.access_end ? formatDate(user.access_end) : 'No end date'}</dd>

        <dt className="portal-muted">Member since</dt>
        <dd style={{ margin: 0 }}>{formatDate(user.created_at)}</dd>

        <dt className="portal-muted">Last sign-in</dt>
        <dd style={{ margin: 0 }}>{formatDateTime(user.last_login_at)}</dd>

        <dt className="portal-muted">Quizzes passed</dt>
        <dd style={{ margin: 0 }}>{passed} of {attempts.length || 0} attempts</dd>
      </dl>

      {user.note && (
        <div className="portal-notice" style={{ marginTop: 16 }}>
          <strong>Note from the trainer:</strong> {user.note}
        </div>
      )}

      <section className="portal-section">
        <div className="portal-section-head">
          <h2>Completion</h2>
        </div>

        <div className="portal-card">
          <div className="portal-progress" style={{ maxWidth: 480 }}>
            <div className="portal-progress-label">
              <span>{completedModules.length} of {progress.length} modules complete</span>
              <strong>{percent}%</strong>
            </div>
            <div className="portal-progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
              <div className="portal-progress-fill" style={{ width: `${Math.max(2, percent)}%` }} />
            </div>
          </div>

          <p className="portal-small portal-muted" style={{ margin: '14px 0 0' }}>
            {certificateReady
              ? 'Every module is complete. Your record of completion is ready to print.'
              : 'Complete every document and pass each quiz to finish the pathway.'}
          </p>

          <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
            <Link className="portal-button" href="/portal/profile/certificate">
              {certificateReady ? 'View record of completion' : 'Preview record'}
            </Link>
          </div>
        </div>
      </section>

      <section className="portal-section">
        <div className="portal-section-head">
          <h2>Practical work</h2>
          <Link href="/portal/modules">Open a module →</Link>
        </div>

        {submissions.length === 0 ? (
          <p className="portal-empty">Nothing submitted yet.</p>
        ) : (
          <div className="portal-rows">
            {submissions.map((entry) => (
              <div key={entry.id} className="portal-row">
                <div className="portal-row-main">
                  <strong>{entry.title}</strong>
                  <p>
                    Sent {formatDateTime(entry.created_at)}
                    {entry.score !== null ? ` · Score ${entry.score}%` : ''}
                    {entry.feedback ? ` · ${entry.feedback}` : ''}
                  </p>
                  {portalFileUrl(entry.file_url) && (
                    <p style={{ marginTop: 6 }}>
                      {/*
                        * The gated URL. A submission is the member's own work,
                        * but it sits in the same bucket namespace and the raw
                        * public URL would be a permanent unauthenticated link to
                        * it. Same gate, same route.
                        */}
                      <a
                        href={portalFileUrl(entry.file_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open submitted file
                      </a>
                    </p>
                  )}
                </div>
                <span className="portal-badge" data-tone={entry.status === 'approved' ? 'green' : entry.status === 'rejected' ? 'red' : 'orange'}>
                  {entry.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="portal-section">
        <div className="portal-section-head">
          <h2>Quiz attempts</h2>
        </div>

        {attempts.length === 0 ? (
          <p className="portal-empty">No quiz attempts yet.</p>
        ) : (
          <div className="portal-rows">
            {attempts.map((attempt) => (
              <div key={`${attempt.quiz_id}-${attempt.created_at}`} className="portal-row">
                <div className="portal-row-main">
                  <strong>{attempt.title}</strong>
                  <p>
                    {formatDateTime(attempt.created_at)} · {attempt.score}% ·{' '}
                    {attempt.passed ? 'Passed' : 'Not passed'}
                  </p>
                </div>
                <Link className="portal-button portal-button-secondary" href={`/portal/quiz/${attempt.slug}`}>
                  Open
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

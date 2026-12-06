import Link from 'next/link';

import { listAttempts, listDocuments } from '@/lib/portal/content';
import { currentAccess } from '@/lib/portal/guard';
import { moduleProgress, overallPercent } from '@/lib/portal/progress';
import { formatDate } from '@/lib/portal/users';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Record of completion — Scientific Molding portal',
  robots: { index: false, follow: false },
};

/**
 * Record of completion.
 *
 * ── Why this is not called a certificate ───────────────────────────────
 * A certificate implies an accredited award with a number and an issuing body.
 * This is the member's record of what they completed in the portal, which the
 * trainer can endorse separately. Calling it what it is keeps the claim honest.
 *
 * The page prints cleanly (`@media print` in `portal.css` hides the chrome), so
 * a member can keep a PDF from the browser without a server-side generator.
 */
export default async function CertificatePage() {
  const access = await currentAccess();
  if (!access) return null;

  const { user } = access;

  const [attempts, documents] = await Promise.all([
    listAttempts(user.id),
    listDocuments(),
  ]);

  const progress = await moduleProgress(user.id, attempts);
  const percent = overallPercent(progress);
  const complete = progress.every((entry) => entry.status === 'completed');

  const completedAt = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kuala_Lumpur',
  });

  return (
    <>
      <Link className="portal-back" href="/portal/profile">
        ← Profile
      </Link>

      <div className="portal-cert">
        <p className="portal-eyebrow" style={{ margin: 0 }}>Scientific Molding Training Series</p>
        <h2>Record of completion</h2>
        <p>{complete ? 'Full pathway' : 'Partial record — pathway not yet complete'}</p>

        <div className="portal-cert-name">{user.name || user.email}</div>
        <p className="portal-small" style={{ marginBottom: 22 }}>{user.email}</p>

        <div style={{ display: 'grid', gap: 8, textAlign: 'left', maxWidth: 620, margin: '0 auto' }}>
          {progress.map((entry, index) => (
            <div
              key={entry.slug}
              style={{
                display: 'flex',
                gap: 12,
                alignItems: 'baseline',
                padding: '9px 14px',
                borderRadius: 10,
                background: entry.status === 'completed' ? '#eaf4ee' : '#f7f4ee',
                fontSize: 13,
              }}
            >
              <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--portal-muted)', width: 22 }}>
                {String(index + 1).padStart(2, '0')}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>{entry.title}</span>
              <span style={{ color: 'var(--portal-muted)', fontSize: 12 }}>
                {entry.quizScore !== null ? `Quiz ${entry.quizScore}%` : 'No quiz'}
              </span>
              <span style={{ fontWeight: 600, fontSize: 12 }}>
                {entry.status === 'completed' ? 'Complete' : `${entry.percent}%`}
              </span>
            </div>
          ))}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 26,
            marginTop: 28,
            paddingTop: 20,
            borderTop: '1px solid var(--portal-line)',
            fontSize: 12,
            color: 'var(--portal-muted)',
          }}
        >
          <span>Pathway progress: <strong style={{ color: 'var(--portal-ink)' }}>{percent}%</strong></span>
          <span>Documents available: <strong style={{ color: 'var(--portal-ink)' }}>{documents.length}</strong></span>
          <span>Access until: <strong style={{ color: 'var(--portal-ink)' }}>{formatDate(user.access_end)}</strong></span>
          <span>Generated: <strong style={{ color: 'var(--portal-ink)' }}>{completedAt}</strong></span>
        </div>

        <p className="portal-small portal-muted" style={{ marginTop: 22, maxWidth: 560, marginInline: 'auto' }}>
          This record lists the modules completed in the member portal. For an
          HRD Corp claim or a formal certificate, contact the trainer — the
          attendance record and assessment sign-off are issued separately.
        </p>
      </div>

      <p className="portal-small portal-muted" style={{ marginTop: 14 }}>
        Print this page (Ctrl/Cmd + P) to keep a copy. The portal chrome is hidden
        automatically when printing.
      </p>
    </>
  );
}

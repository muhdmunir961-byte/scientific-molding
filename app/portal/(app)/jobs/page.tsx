import { listJobs } from '@/lib/portal/content';
import { formatDay } from '@/lib/portal/format';
import { findPortalModule } from '@/lib/portal/modules';

export const dynamic = 'force-dynamic';

/** Roles shared with the member network. */
export default async function JobsPage() {
  const jobs = await listJobs();

  return (
    <>
      <p className="portal-eyebrow">Opportunities</p>
      <h1 className="portal-title">Jobs and placements</h1>
      <p className="portal-lead">
        Roles shared with the training network — process, tooling, quality and
        production positions from companies that work with the programme. Always
        verify the details with the employer before applying.
      </p>

      {jobs.length === 0 ? (
        <p className="portal-empty">No roles are open right now. Check back soon.</p>
      ) : (
        <div className="portal-rows">
          {jobs.map((job) => {
            const module = job.module_slug ? findPortalModule(job.module_slug) : null;
            const apply = job.apply_url || (job.contact_email ? `mailto:${job.contact_email}` : '');

            return (
              <article key={job.id} className="portal-card">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                  <span className="portal-badge" data-tone="dark">{job.employment_type}</span>
                  {job.location && <span className="portal-badge">{job.location}</span>}
                  {module && <span className="portal-badge">{module.title}</span>}
                  <span className="portal-small portal-muted" style={{ marginLeft: 'auto' }}>
                    Posted {formatDay(job.created_at)}
                    {job.closes_at ? ` · closes ${formatDay(job.closes_at)}` : ''}
                  </span>
                </div>

                <h2 style={{ fontFamily: 'var(--font-poppins)', fontSize: 18, margin: '0 0 4px', letterSpacing: '-0.01em' }}>
                  {job.title}
                </h2>
                <p className="portal-small portal-muted" style={{ margin: '0 0 12px' }}>
                  {job.company || 'Confidential employer'}
                </p>

                {job.description && (
                  <p style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.65, margin: '0 0 16px' }}>
                    {job.description}
                  </p>
                )}

                {apply ? (
                  <a
                    className="portal-button"
                    href={apply}
                    target={job.apply_url ? '_blank' : undefined}
                    rel={job.apply_url ? 'noopener noreferrer' : undefined}
                  >
                    {job.apply_url ? 'View role' : 'Email the employer'}
                  </a>
                ) : (
                  <p className="portal-small portal-muted" style={{ margin: 0 }}>
                    No application link was published. Contact the trainer for an introduction.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

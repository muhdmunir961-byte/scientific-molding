import Link from 'next/link';

import { listAttempts } from '@/lib/portal/content';
import { PORTAL_MODULES } from '@/lib/portal/modules';
import { currentAccess } from '@/lib/portal/guard';
import { moduleProgress, overallPercent } from '@/lib/portal/progress';

export const dynamic = 'force-dynamic';

/** The seven modules, with what is inside each one. */
export default async function ModulesPage() {
  const access = await currentAccess();
  if (!access) return null;

  const attempts = await listAttempts(access.user.id);

  const progress = await moduleProgress(access.user.id, attempts);
  const percent = overallPercent(progress);

  return (
    <>
      <p className="portal-eyebrow">Curriculum</p>
      <h1 className="portal-title">Seven modules. One learning path.</h1>
      <p className="portal-lead">
        Start at the foundation and move through materials, process development,
        parameter setting, defects and process portability. Each module carries its
        own documents, practical work and quiz.
      </p>

      <div className="portal-progress" style={{ maxWidth: 420, marginBottom: 22 }}>
        <div className="portal-progress-label">
          <span>Pathway progress</span>
          <strong>{percent}%</strong>
        </div>
        <div className="portal-progress-track">
          <div className="portal-progress-fill" style={{ width: `${Math.max(2, percent)}%` }} />
        </div>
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
                    <span>{state?.lessonsDone ?? 0} of {state?.lessonsTotal ?? 0} lessons</span>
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
    </>
  );
}

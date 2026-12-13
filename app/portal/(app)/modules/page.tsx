import Link from 'next/link';

import { listAttempts } from '@/lib/portal/content';
import { curriculumFor, moduleLabCount } from '@/lib/portal/curriculum';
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

      {/*
        The two kinds of module, said once at the top.

        Without it the list gave no way to know that opening a Module 1 practical
        gets a simulator and a printable jobsheet while opening a Module 2 lesson
        gets a page of reading. That is a real difference in the material, but it
        looked like a fault.
      */}
      <div className="portal-key">
        <span>
          <strong>Lab</strong> — read, run the procedure, use the simulator, print the
          jobsheet. Module 1&rsquo;s fifteen practical studies.
        </span>
        <span>
          <strong>Reading</strong> — the written lesson and the module&rsquo;s knowledge
          check. The other five Module 1 lessons and every lesson in Modules 2&ndash;7.
        </span>
      </div>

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
          const curriculum = curriculumFor(module.slug);
          const total = curriculum?.lessons.length ?? 0;
          const labs = moduleLabCount(module.slug);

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
                <p className="portal-module-kinds">
                  {labs > 0 ? (
                    <>
                      <span className="portal-kind" data-kind="lab">
                        {labs} lab{labs === 1 ? '' : 's'}
                      </span>
                      {total - labs > 0 && (
                        <span className="portal-kind" data-kind="reading">
                          {total - labs} reading
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="portal-kind" data-kind="reading">
                      {total} reading lessons
                    </span>
                  )}
                </p>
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

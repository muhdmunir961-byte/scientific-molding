import Link from 'next/link';

import { listDocuments, listQuizzes, listAttempts } from '@/lib/portal/content';
import { PORTAL_MODULES } from '@/lib/portal/modules';
import { currentAccess } from '@/lib/portal/guard';

export const dynamic = 'force-dynamic';

/** The seven modules, with what is inside each one. */
export default async function ModulesPage() {
  const access = await currentAccess();
  if (!access) return null;

  const [documents, quizzes, attempts] = await Promise.all([
    listDocuments(),
    listQuizzes(),
    listAttempts(access.user.id),
  ]);

  const bestBySlug = new Map<string, number>();
  for (const attempt of attempts) {
    bestBySlug.set(attempt.slug, Math.max(bestBySlug.get(attempt.slug) ?? 0, attempt.score));
  }

  return (
    <>
      <p className="portal-eyebrow">Curriculum</p>
      <h1 className="portal-title">Seven modules. One learning path.</h1>
      <p className="portal-lead">
        Start at the foundation and move through materials, process development,
        parameter setting, defects and process portability. Each module carries its
        own documents, practical work and quiz.
      </p>

      <div className="portal-module-list">
        {PORTAL_MODULES.map((module, index) => {
          const docs = documents.filter((doc) => doc.module_slug === module.slug).length;
          const quiz = quizzes.find((entry) => entry.module_slug === module.slug);
          const best = quiz ? bestBySlug.get(quiz.slug) : undefined;

          return (
            <Link key={module.slug} className="portal-module" href={`/portal/modules/${module.slug}`}>
              <span className="portal-module-index">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <h3>{module.title}</h3>
                <p>{module.tagline}</p>
              </div>
              <div className="portal-module-meta">
                <span className="portal-badge">{module.days} days · {module.level}</span>
                <span className="portal-badge" data-tone={best !== undefined ? 'green' : 'default'}>
                  {best !== undefined ? `Quiz ${best}%` : `${docs} files`}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}

/**
 * Portal analytics — the aggregates behind the admin charts.
 *
 * ── Why SQL aggregates rather than counting in JavaScript ──────────────
 * The tables are small today, but counting by fetching every row would make the
 * admin page slower as the portal grows, for no benefit. Each chart is one
 * grouped query.
 *
 * ── Why the labels are resolved here ───────────────────────────────────
 * A chart axis that says `m4-process-development` is a database key, not a
 * module. Mapping to titles here means every consumer of the data shows the
 * same name, and a missing module still falls back to the slug rather than
 * disappearing.
 */

import { ensureSchema, query } from './db';
import { PORTAL_MODULES } from './modules';

export interface ChartDatum {
  label: string;
  value: number;
  /** Optional second number, e.g. pass rate behind a score bar. */
  detail?: string;
}

export interface PortalAnalytics {
  members: ChartDatum[];
  submissions: ChartDatum[];
  documents: ChartDatum[];
  quizScores: ChartDatum[];
  activity: { day: string; count: number }[];
  totals: {
    members: number;
    pending: number;
    documents: number;
    quizzes: number;
    submissions: number;
    threads: number;
  };
}

/** Readable label for a module slug. */
function moduleLabel(slug: string): string {
  if (!slug) return 'General';
  const found = PORTAL_MODULES.find((module) => module.slug === slug);
  return found ? found.title : slug;
}

/** Readable label for a status value. */
function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Collect every aggregate the charts need. */
export async function getPortalAnalytics(): Promise<PortalAnalytics> {
  await ensureSchema();

  const since = new Date(Date.now() - 13 * 864e5).toISOString().slice(0, 10);

  const [memberRows, submissionRows, documentRows, quizRows, postRows, totals] = await Promise.all([
    query<{ status: string; n: number }>(
      'SELECT status, COUNT(*) AS n FROM portal_users GROUP BY status ORDER BY n DESC',
    ),
    query<{ status: string; n: number }>(
      'SELECT status, COUNT(*) AS n FROM portal_submissions GROUP BY status ORDER BY n DESC',
    ),
    query<{ kind: string; n: number }>(
      'SELECT kind, COUNT(*) AS n FROM portal_documents GROUP BY kind ORDER BY n DESC',
    ),
    query<{ module_slug: string; avg_score: number; attempts: number; passes: number }>(
      `SELECT q.module_slug,
              AVG(a.score) AS avg_score,
              COUNT(a.id) AS attempts,
              SUM(a.passed) AS passes
         FROM portal_attempts a
         JOIN portal_quizzes q ON q.id = a.quiz_id
        GROUP BY q.module_slug`,
    ),
    query<{ day: string; n: number }>(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n
         FROM portal_posts
        WHERE substr(created_at, 1, 10) >= ?
        GROUP BY day
        ORDER BY day`,
      [since],
    ),
    query<{
      members: number;
      pending: number;
      documents: number;
      quizzes: number;
      submissions: number;
      threads: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM portal_users) AS members,
         (SELECT COUNT(*) FROM portal_users WHERE status = 'pending') AS pending,
         (SELECT COUNT(*) FROM portal_documents WHERE published = 1) AS documents,
         (SELECT COUNT(*) FROM portal_quizzes WHERE published = 1) AS quizzes,
         (SELECT COUNT(*) FROM portal_submissions) AS submissions,
         (SELECT COUNT(*) FROM portal_posts) AS threads`,
    ),
  ]);

  /* Fill the fourteen-day window so quiet days show as a gap, not as missing. */
  const counts = new Map(postRows.map((row) => [row.day, row.n]));
  const activity: { day: string; count: number }[] = [];
  for (let index = 13; index >= 0; index -= 1) {
    const date = new Date(Date.now() - index * 864e5).toISOString().slice(0, 10);
    activity.push({ day: date, count: counts.get(date) ?? 0 });
  }

  return {
    members: memberRows.map((row) => ({ label: titleCase(row.status), value: row.n })),
    submissions: submissionRows.map((row) => ({ label: titleCase(row.status), value: row.n })),
    documents: documentRows.map((row) => ({ label: titleCase(row.kind), value: row.n })),
    quizScores: quizRows
      .map((row) => ({
        label: moduleLabel(row.module_slug),
        value: Math.round(row.avg_score ?? 0),
        detail: `${row.attempts} attempt${row.attempts === 1 ? '' : 's'} · ${
          row.attempts > 0 ? Math.round((row.passes / row.attempts) * 100) : 0
        }% passed`,
      }))
      .sort((a, b) => b.value - a.value),
    activity,
    totals: totals[0] ?? {
      members: 0,
      pending: 0,
      documents: 0,
      quizzes: 0,
      submissions: 0,
      threads: 0,
    },
  };
}

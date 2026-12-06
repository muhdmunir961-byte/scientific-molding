/**
 * Module progress — what a member has opened and what they have passed.
 *
 * ── Why "viewed" is the unit for documents ─────────────────────────────
 * There is no reliable way to know a PDF was read. "Opened it in the portal"
 * is the honest signal, and it is what a learning path needs: the next action
 * can point at what the member has not opened yet, rather than guessing.
 *
 * ── Why the quiz is one step, not per question ─────────────────────────
 * The module has one knowledge check. Passing it is the milestone; per-question
 * granularity would add a table and change no decision.
 *
 * Progress is derived, never stored as a percentage: the document set can grow
 * when the trainer uploads a new SOP, and a stored 100% would then be a lie.
 */

import { ensureSchema, exec, query } from './db';
import { listDocuments } from './content';
import { PORTAL_MODULES } from './modules';

/** One module's state for a member. */
export interface ModuleProgress {
  slug: string;
  title: string;
  docsTotal: number;
  docsViewed: number;
  quizPassed: boolean;
  quizScore: number | null;
  percent: number;
  status: 'not_started' | 'in_progress' | 'completed';
}

/** Record that a member opened a document in the portal. Idempotent. */
export async function recordDocumentView(userId: string, documentId: string): Promise<void> {
  await ensureSchema();
  await exec(
    `INSERT OR IGNORE INTO portal_progress (user_id, item_type, item_id, created_at)
     VALUES (?, 'document', ?, ?)`,
    [userId, documentId, new Date().toISOString()],
  );
}

/** Document ids the member has opened. */
export async function viewedDocumentIds(userId: string): Promise<Set<string>> {
  await ensureSchema();
  const rows = await query<{ item_id: string }>(
    `SELECT item_id FROM portal_progress
      WHERE user_id = ? AND item_type = 'document'`,
    [userId],
  );
  return new Set(rows.map((row) => row.item_id));
}

/**
 * Progress for every module.
 * @param userId portal user id
 * @param attempts the member's quiz attempts (already fetched by the page)
 */
export async function moduleProgress(
  userId: string,
  attempts: { slug: string; score: number; passed: number }[],
): Promise<ModuleProgress[]> {
  await ensureSchema();

  const [documents, viewed] = await Promise.all([
    listDocuments(),
    viewedDocumentIds(userId),
  ]);

  const best = new Map<string, { score: number; passed: boolean }>();
  for (const attempt of attempts) {
    const current = best.get(attempt.slug);
    if (!current || attempt.score > current.score) {
      best.set(attempt.slug, { score: attempt.score, passed: attempt.passed === 1 });
    }
  }

  const quizModuleBySlug = await query<{ slug: string; module_slug: string }>(
    'SELECT slug, module_slug FROM portal_quizzes WHERE published = 1',
  );
  const moduleOfQuiz = new Map(quizModuleBySlug.map((row) => [row.slug, row.module_slug]));

  return PORTAL_MODULES.map((module) => {
    const docs = documents.filter((doc) => doc.module_slug === module.slug);
    const docsViewed = docs.filter((doc) => viewed.has(doc.id)).length;

    const moduleQuiz = [...best.entries()].find(
      ([slug]) => moduleOfQuiz.get(slug) === module.slug,
    );
    const quizPassed = moduleQuiz?.[1].passed ?? false;
    const quizScore = moduleQuiz?.[1].score ?? null;

    const total = docs.length + 1;
    const done = docsViewed + (quizPassed ? 1 : 0);
    const percent = total === 0 ? 0 : Math.round((done / total) * 100);

    return {
      slug: module.slug,
      title: module.title,
      docsTotal: docs.length,
      docsViewed,
      quizPassed,
      quizScore,
      percent,
      status: percent >= 100 ? 'completed' : done > 0 ? 'in_progress' : 'not_started',
    };
  });
}

/** Overall pathway percentage, rounded. */
export function overallPercent(modules: ModuleProgress[]): number {
  if (modules.length === 0) return 0;
  return Math.round(modules.reduce((sum, module) => sum + module.percent, 0) / modules.length);
}

/** The first module the member has not finished, or null when all are done. */
export function nextModule(modules: ModuleProgress[]): ModuleProgress | null {
  return modules.find((module) => module.status !== 'completed') ?? null;
}

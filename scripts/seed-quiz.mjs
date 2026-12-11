#!/usr/bin/env node
/**
 * Publish one quiz from `content/portal/*.json` into the datastore.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THIS IS A SCRIPT AND NOT PART OF THE DEPLOY SEED
 *
 *  `seed-portal.mjs` is insert-only, and that is the right behaviour for
 *  content with no edit surface: a document row that already exists should not
 *  be rewritten on every deploy.
 *
 *  A quiz is different. It has to change when the lesson changes, or the course
 *  ends up asking about a target it no longer teaches. And it cannot be fixed
 *  from the admin panel alone, because a twelve-question exam is easier to
 *  review in a diff than in a form.
 *
 *  So quizzes live in `content/`, are reviewed in git, and are published here.
 *  The replace is deliberate: the questions for this slug are deleted and
 *  rewritten in one operation, because half an old exam mixed with half a new
 *  one is worse than either.
 *
 *  ── Recorded attempts are safe ──────────────────────────────────────────
 *  `portal_attempts` stores the score and total each attempt earned at the time.
 *  Replacing the questions therefore does not rewrite history: a member who
 *  passed the old exam passed it, and the record says so.
 *
 * Usage:
 *
 *   PORTAL_D1_ACCOUNT_ID=… PORTAL_D1_DATABASE_ID=… PORTAL_D1_TOKEN=… \
 *     node scripts/seed-quiz.mjs content/portal/m1-quiz.json
 *
 *   Add `--dry` to print what would change without writing.
 * ════════════════════════════════════════════════════════════════════════
 */

import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const API = 'https://api.cloudflare.com/client/v4';
const accountId = (process.env.PORTAL_D1_ACCOUNT_ID ?? '').trim();
const databaseId = (process.env.PORTAL_D1_DATABASE_ID ?? '').trim();
const token = (process.env.PORTAL_D1_TOKEN ?? '').trim();

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { dry: { type: 'boolean', default: false } },
});

const file = positionals[0];
if (!file) {
  console.error('Usage: node scripts/seed-quiz.mjs <quiz.json> [--dry]');
  process.exit(1);
}
if (!accountId || !databaseId || !token) {
  console.error('Set PORTAL_D1_ACCOUNT_ID, PORTAL_D1_DATABASE_ID and PORTAL_D1_TOKEN first.');
  process.exit(1);
}

async function d1(body) {
  const response = await fetch(`${API}/accounts/${accountId}/d1/database/${databaseId}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  if (!json.success) throw new Error(JSON.stringify(json.errors));
  return json.result;
}

const rows = async (sql, params = []) => (await d1({ sql, params }))[0]?.results ?? [];

const id = (prefix) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

/* ------------------------------------------------------------------ check */

const quiz = JSON.parse(readFileSync(file, 'utf8'));

if (!quiz.slug || !quiz.title || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
  console.error('The file needs a slug, a title and at least one question.');
  process.exit(1);
}

/*
 * Validate before writing anything.
 *
 * A quiz with an out-of-range `answerIndex` grades every member wrong and looks
 * like a server bug. Catching it here means the failure happens at publish
 * time, in front of the person who can fix it, instead of in front of a member.
 */
quiz.questions.forEach((question, index) => {
  if (!question.prompt || !Array.isArray(question.options) || question.options.length < 2) {
    throw new Error(`Question ${index + 1} needs a prompt and at least two options.`);
  }
  if (
    !Number.isInteger(question.answerIndex) ||
    question.answerIndex < 0 ||
    question.answerIndex >= question.options.length
  ) {
    throw new Error(
      `Question ${index + 1} answers index ${question.answerIndex} but has ${question.options.length} options.`,
    );
  }
  if (!question.explanation) {
    throw new Error(`Question ${index + 1} has no explanation. A grade without a reason teaches nothing.`);
  }
});

const passScore = Number(quiz.passScore ?? 70);
if (!Number.isFinite(passScore) || passScore < 1 || passScore > 100) {
  throw new Error(`passScore must be 1–100, got ${quiz.passScore}.`);
}

/*
 * A quiz with no module cannot be found.
 *
 * Both the module overview and the lesson's Exercises tab locate a quiz with
 * `quizzes.find(q => q.module_slug === slug)`. A blank module_slug therefore
 * publishes a quiz that exists, grades, and is linked from nowhere — it is
 * reachable only by typing its URL. Defaulting to '' turned a missing field
 * into an invisible quiz, so the field is now required.
 */
if (!quiz.moduleSlug) {
  throw new Error(
    `${quiz.slug}: quiz JSON must set "moduleSlug" (e.g. "m1-fundamental"), ` +
      'or the quiz will be published with no page linking to it.',
  );
}

const now = new Date().toISOString();

/* ------------------------------------------------------------------ write */

const existing = await rows(
  'SELECT id, module_slug, title, description, pass_score FROM portal_quizzes WHERE slug = ?',
  [quiz.slug],
);

const current = existing[0] ?? null;
const before = current
  ? await rows('SELECT prompt, options_json, answer_index FROM portal_questions WHERE quiz_id = ? ORDER BY sort', [
      current.id,
    ])
  : [];

const same =
  current &&
  current.module_slug === quiz.moduleSlug &&
  current.title === quiz.title &&
  current.description === (quiz.description ?? '') &&
  Number(current.pass_score) === passScore &&
  before.length === quiz.questions.length &&
  before.every(
    (row, index) =>
      row.prompt === quiz.questions[index].prompt &&
      row.options_json === JSON.stringify(quiz.questions[index].options) &&
      Number(row.answer_index) === quiz.questions[index].answerIndex,
  );

if (same) {
  console.log(`${quiz.slug}: unchanged (${quiz.questions.length} questions).`);
  process.exit(0);
}

console.log(
  `${quiz.slug}: ${current ? `replacing ${before.length} questions with ${quiz.questions.length}` : `creating with ${quiz.questions.length} questions`}`,
);

if (values.dry) {
  console.log('Dry run — nothing written.');
  process.exit(0);
}

const quizId = current?.id ?? id('quiz');

if (!current) {
  await d1({
    sql: `INSERT INTO portal_quizzes
            (id, slug, module_slug, title, description, pass_score, published, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    params: [quizId, quiz.slug, quiz.moduleSlug, quiz.title, quiz.description ?? '', passScore, now],
  });
} else {
  await d1({ sql: 'DELETE FROM portal_questions WHERE quiz_id = ?', params: [quizId] });
  await d1({
    sql: `UPDATE portal_quizzes
             SET module_slug = ?, title = ?, description = ?, pass_score = ?, published = 1
           WHERE id = ?`,
    params: [quiz.moduleSlug, quiz.title, quiz.description ?? '', passScore, quizId],
  });
}

for (const [index, question] of quiz.questions.entries()) {
  await d1({
    sql: `INSERT INTO portal_questions
            (id, quiz_id, prompt, options_json, answer_index, explanation, sort)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    params: [
      id('q'),
      quizId,
      question.prompt,
      JSON.stringify(question.options),
      question.answerIndex,
      question.explanation,
      index,
    ],
  });
}

const after = await rows('SELECT COUNT(*) AS n FROM portal_questions WHERE quiz_id = ?', [quizId]);
console.log(`Done. ${quiz.slug} now holds ${after[0]?.n ?? 0} questions, pass mark ${passScore}%.`);

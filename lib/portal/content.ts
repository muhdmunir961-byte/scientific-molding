/**
 * Portal content — documents, forum, jobs, submissions and quizzes.
 *
 * Every read is scoped by the caller: member-facing functions only ever return
 * published rows, and admin-facing ones live behind `requireSession()` in the
 * route. Keeping the two shapes in one module makes that rule visible — a new
 * query has one obvious place to go and cannot quietly default to "everything".
 */

import { ensureSchema, exec, first, newId, nowIso, query, type SqlValue } from './db';

/* ------------------------------------------------------------------ *
 * Documents: scope, SOP, jobsheet, format, material
 * ------------------------------------------------------------------ */

export const DOCUMENT_KINDS = ['material', 'scope', 'sop', 'jobsheet', 'format'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  material: 'Training material',
  scope: 'Scope of work',
  sop: 'SOP',
  jobsheet: 'Job sheet',
  format: 'Format / template',
};

export interface PortalDocument {
  id: string;
  kind: string;
  module_slug: string;
  title: string;
  description: string;
  file_url: string;
  file_type: string;
  version: string;
  published: number;
  sort: number;
  created_at: string;
}

/** Published documents, optionally filtered by kind or module. */
export async function listDocuments(filter: {
  kind?: string;
  moduleSlug?: string;
  includeDrafts?: boolean;
} = {}): Promise<PortalDocument[]> {
  await ensureSchema();

  const where: string[] = [];
  const params: SqlValue[] = [];

  if (!filter.includeDrafts) where.push('published = 1');
  if (filter.kind) {
    where.push('kind = ?');
    params.push(filter.kind);
  }
  if (filter.moduleSlug) {
    where.push('module_slug = ?');
    params.push(filter.moduleSlug);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return query<PortalDocument>(
    `SELECT * FROM portal_documents ${clause} ORDER BY module_slug, kind, sort, created_at`,
    params,
  );
}

/** Create a document row. */
export async function createDocument(input: {
  kind: DocumentKind;
  moduleSlug?: string;
  title: string;
  description?: string;
  fileUrl?: string;
  fileType?: string;
  version?: string;
  published?: boolean;
  sort?: number;
}): Promise<string> {
  await ensureSchema();
  const id = newId('doc');
  await exec(
    `INSERT INTO portal_documents
       (id, kind, module_slug, title, description, file_url, file_type, version, published, sort, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.kind,
      input.moduleSlug ?? '',
      input.title,
      input.description ?? '',
      input.fileUrl ?? '',
      input.fileType ?? '',
      input.version ?? '1.0',
      input.published === false ? 0 : 1,
      input.sort ?? 0,
      nowIso(),
    ],
  );
  return id;
}

/** Update a document row. */
export async function updateDocument(
  id: string,
  input: Partial<Omit<PortalDocument, 'id' | 'created_at'>>,
): Promise<void> {
  await ensureSchema();
  const sets: string[] = [];
  const params: SqlValue[] = [];

  const fields: [keyof typeof input, string][] = [
    ['kind', 'kind'],
    ['module_slug', 'module_slug'],
    ['title', 'title'],
    ['description', 'description'],
    ['file_url', 'file_url'],
    ['file_type', 'file_type'],
    ['version', 'version'],
    ['published', 'published'],
    ['sort', 'sort'],
  ];

  for (const [key, column] of fields) {
    const value = input[key];
    if (value !== undefined) {
      sets.push(`${column} = ?`);
      params.push(value as SqlValue);
    }
  }

  if (!sets.length) return;
  params.push(id);
  await exec(`UPDATE portal_documents SET ${sets.join(', ')} WHERE id = ?`, params);
}

/** Delete a document row. The stored file is left in R2 on purpose. */
export async function deleteDocument(id: string): Promise<void> {
  await ensureSchema();
  await exec('DELETE FROM portal_documents WHERE id = ?', [id]);
}

/* ------------------------------------------------------------------ *
 * Forum
 * ------------------------------------------------------------------ */

export interface ForumPost {
  id: string;
  user_id: string;
  module_slug: string;
  category: string;
  title: string;
  body: string;
  pinned: number;
  locked: number;
  created_at: string;
  updated_at: string;
  author_name?: string;
  author_picture?: string;
  reply_count?: number;
}

/** Threads with author and reply count, newest first, pinned on top. */
export async function listPosts(limit = 50): Promise<ForumPost[]> {
  await ensureSchema();
  return query<ForumPost>(
    `SELECT p.*, u.name AS author_name, u.picture AS author_picture,
            (SELECT COUNT(*) FROM portal_replies r WHERE r.post_id = p.id) AS reply_count
       FROM portal_posts p
       LEFT JOIN portal_users u ON u.id = p.user_id
      ORDER BY p.pinned DESC, p.created_at DESC
      LIMIT ?`,
    [limit],
  );
}

/** Threads for one module. */
export async function listPostsForModule(moduleSlug: string, limit = 20): Promise<ForumPost[]> {
  await ensureSchema();
  return query<ForumPost>(
    `SELECT p.*, u.name AS author_name, u.picture AS author_picture,
            (SELECT COUNT(*) FROM portal_replies r WHERE r.post_id = p.id) AS reply_count
       FROM portal_posts p
       LEFT JOIN portal_users u ON u.id = p.user_id
      WHERE p.module_slug = ?
      ORDER BY p.pinned DESC, p.created_at DESC
      LIMIT ?`,
    [moduleSlug, limit],
  );
}

/** One thread with its replies. */
export async function getPost(id: string): Promise<{
  post: ForumPost | null;
  replies: (ForumPost & { author_name: string; author_picture: string })[];
}> {
  await ensureSchema();

  const post = await first<ForumPost>(
    `SELECT p.*, u.name AS author_name, u.picture AS author_picture
       FROM portal_posts p
       LEFT JOIN portal_users u ON u.id = p.user_id
      WHERE p.id = ?`,
    [id],
  );

  const replies = await query<ForumPost & { author_name: string; author_picture: string }>(
    `SELECT r.*, u.name AS author_name, u.picture AS author_picture
       FROM portal_replies r
       LEFT JOIN portal_users u ON u.id = r.user_id
      WHERE r.post_id = ?
      ORDER BY r.created_at`,
    [id],
  );

  return { post, replies };
}

/** Create a thread. */
export async function createPost(input: {
  userId: string;
  moduleSlug?: string;
  category?: string;
  title: string;
  body: string;
}): Promise<string> {
  await ensureSchema();
  const id = newId('post');
  const timestamp = nowIso();
  await exec(
    `INSERT INTO portal_posts
       (id, user_id, module_slug, category, title, body, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.userId,
      input.moduleSlug ?? '',
      input.category ?? 'general',
      input.title,
      input.body,
      timestamp,
      timestamp,
    ],
  );
  return id;
}

/** Add a reply. Returns false when the thread is locked. */
export async function createReply(input: {
  postId: string;
  userId: string;
  body: string;
}): Promise<boolean> {
  await ensureSchema();
  const post = await first<{ locked: number }>('SELECT locked FROM portal_posts WHERE id = ?', [
    input.postId,
  ]);
  if (!post) return false;
  if (post.locked) return false;

  await exec(
    'INSERT INTO portal_replies (id, post_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)',
    [newId('rep'), input.postId, input.userId, input.body, nowIso()],
  );
  return true;
}

/** Moderation: pin, lock or delete. */
export async function moderatePost(
  id: string,
  action: 'pin' | 'unpin' | 'lock' | 'unlock' | 'delete',
): Promise<void> {
  await ensureSchema();
  if (action === 'delete') {
    await exec('DELETE FROM portal_replies WHERE post_id = ?', [id]);
    await exec('DELETE FROM portal_posts WHERE id = ?', [id]);
    return;
  }
  const column = action === 'pin' || action === 'unpin' ? 'pinned' : 'locked';
  const value = action === 'pin' || action === 'lock' ? 1 : 0;
  await exec(`UPDATE portal_posts SET ${column} = ? WHERE id = ?`, [value, id]);
}

/* ------------------------------------------------------------------ *
 * Jobs
 * ------------------------------------------------------------------ */

export interface PortalJob {
  id: string;
  title: string;
  company: string;
  location: string;
  employment_type: string;
  description: string;
  apply_url: string;
  contact_email: string;
  module_slug: string;
  status: string;
  closes_at: string | null;
  created_at: string;
}

/** Open jobs, newest first. */
export async function listJobs(includeClosed = false): Promise<PortalJob[]> {
  await ensureSchema();
  const clause = includeClosed ? '' : "WHERE status = 'open'";
  return query<PortalJob>(
    `SELECT * FROM portal_jobs ${clause} ORDER BY created_at DESC`,
  );
}

/** Create a job listing. */
export async function createJob(input: Omit<PortalJob, 'id' | 'created_at'>): Promise<string> {
  await ensureSchema();
  const id = newId('job');
  await exec(
    `INSERT INTO portal_jobs
       (id, title, company, location, employment_type, description, apply_url,
        contact_email, module_slug, status, closes_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.title,
      input.company,
      input.location,
      input.employment_type,
      input.description,
      input.apply_url,
      input.contact_email,
      input.module_slug,
      input.status,
      input.closes_at,
      nowIso(),
    ],
  );
  return id;
}

/** Update a job listing. */
export async function updateJob(
  id: string,
  input: Partial<Omit<PortalJob, 'id' | 'created_at'>>,
): Promise<void> {
  await ensureSchema();
  const fields: [keyof typeof input, string][] = [
    ['title', 'title'],
    ['company', 'company'],
    ['location', 'location'],
    ['employment_type', 'employment_type'],
    ['description', 'description'],
    ['apply_url', 'apply_url'],
    ['contact_email', 'contact_email'],
    ['module_slug', 'module_slug'],
    ['status', 'status'],
    ['closes_at', 'closes_at'],
  ];
  const sets: string[] = [];
  const params: SqlValue[] = [];
  for (const [key, column] of fields) {
    const value = input[key];
    if (value !== undefined) {
      sets.push(`${column} = ?`);
      params.push(value as SqlValue);
    }
  }
  if (!sets.length) return;
  params.push(id);
  await exec(`UPDATE portal_jobs SET ${sets.join(', ')} WHERE id = ?`, params);
}

/** Delete a job listing. */
export async function deleteJob(id: string): Promise<void> {
  await ensureSchema();
  await exec('DELETE FROM portal_jobs WHERE id = ?', [id]);
}

/* ------------------------------------------------------------------ *
 * Submissions (job sheet / practical work)
 * ------------------------------------------------------------------ */

export interface PortalSubmission {
  id: string;
  user_id: string;
  module_slug: string;
  title: string;
  notes: string;
  file_url: string;
  status: string;
  score: number | null;
  feedback: string;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  author_name?: string;
  author_email?: string;
}

/** A member's own submissions. */
export async function listSubmissionsForUser(userId: string): Promise<PortalSubmission[]> {
  await ensureSchema();
  return query<PortalSubmission>(
    'SELECT * FROM portal_submissions WHERE user_id = ? ORDER BY created_at DESC',
    [userId],
  );
}

/** Every submission, for the admin review queue. */
export async function listAllSubmissions(status?: string): Promise<PortalSubmission[]> {
  await ensureSchema();
  const clause = status ? 'WHERE s.status = ?' : '';
  const params: SqlValue[] = status ? [status] : [];
  return query<PortalSubmission>(
    `SELECT s.*, u.name AS author_name, u.email AS author_email
       FROM portal_submissions s
       LEFT JOIN portal_users u ON u.id = s.user_id
       ${clause}
      ORDER BY s.created_at DESC`,
    params,
  );
}

/** Create a submission. */
export async function createSubmission(input: {
  userId: string;
  moduleSlug: string;
  title: string;
  notes: string;
  fileUrl: string;
}): Promise<string> {
  await ensureSchema();
  const id = newId('sub');
  await exec(
    `INSERT INTO portal_submissions
       (id, user_id, module_slug, title, notes, file_url, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, input.userId, input.moduleSlug, input.title, input.notes, input.fileUrl, nowIso()],
  );
  return id;
}

/** Review a submission. */
export async function reviewSubmission(input: {
  id: string;
  status: 'reviewed' | 'approved' | 'rejected';
  score?: number | null;
  feedback: string;
  reviewer: string;
}): Promise<void> {
  await ensureSchema();
  await exec(
    `UPDATE portal_submissions
        SET status = ?, score = ?, feedback = ?, reviewed_at = ?, reviewed_by = ?
      WHERE id = ?`,
    [
      input.status,
      input.score ?? null,
      input.feedback,
      nowIso(),
      input.reviewer,
      input.id,
    ],
  );
}

/* ------------------------------------------------------------------ *
 * Quizzes
 * ------------------------------------------------------------------ */

export interface Quiz {
  id: string;
  slug: string;
  module_slug: string;
  title: string;
  description: string;
  pass_score: number;
  published: number;
  created_at: string;
}

export interface QuizQuestion {
  id: string;
  quiz_id: string;
  prompt: string;
  options_json: string;
  answer_index: number;
  explanation: string;
  sort: number;
}

/** Every quiz, optionally only published ones. */
export async function listQuizzes(publishedOnly = true): Promise<Quiz[]> {
  await ensureSchema();
  const clause = publishedOnly ? 'WHERE published = 1' : '';
  return query<Quiz>(`SELECT * FROM portal_quizzes ${clause} ORDER BY module_slug, title`);
}

/** One quiz with questions, or null. */
export async function getQuiz(slug: string): Promise<{
  quiz: Quiz | null;
  questions: QuizQuestion[];
}> {
  await ensureSchema();
  const quiz = await first<Quiz>('SELECT * FROM portal_quizzes WHERE slug = ?', [slug]);
  if (!quiz) return { quiz: null, questions: [] };

  const questions = await query<QuizQuestion>(
    'SELECT * FROM portal_questions WHERE quiz_id = ? ORDER BY sort, id',
    [quiz.id],
  );
  return { quiz, questions };
}

/** Best attempt for a user on a quiz, or null. */
export async function bestAttempt(userId: string, quizId: string) {
  await ensureSchema();
  return first<{
    score: number;
    total: number;
    passed: number;
    created_at: string;
  }>(
    `SELECT score, total, passed, created_at
       FROM portal_attempts
      WHERE user_id = ? AND quiz_id = ?
      ORDER BY passed DESC, score DESC, created_at ASC
      LIMIT 1`,
    [userId, quizId],
  );
}

/** Record an attempt and return the new row. */
export async function recordAttempt(input: {
  quizId: string;
  userId: string;
  score: number;
  total: number;
  passed: boolean;
  answers: number[];
}): Promise<void> {
  await ensureSchema();
  await exec(
    `INSERT INTO portal_attempts
       (id, quiz_id, user_id, score, total, passed, answers_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId('att'),
      input.quizId,
      input.userId,
      input.score,
      input.total,
      input.passed ? 1 : 0,
      JSON.stringify(input.answers),
      nowIso(),
    ],
  );
}

/** A member's attempts, newest first. */
export async function listAttempts(userId: string) {
  await ensureSchema();
  return query<{
    quiz_id: string;
    score: number;
    total: number;
    passed: number;
    created_at: string;
    title: string;
    slug: string;
  }>(
    `SELECT a.quiz_id, a.score, a.total, a.passed, a.created_at, q.title, q.slug
       FROM portal_attempts a
       JOIN portal_quizzes q ON q.id = a.quiz_id
      WHERE a.user_id = ?
      ORDER BY a.created_at DESC`,
    [userId],
  );
}

/** Create a quiz, with its questions. */
export async function createQuiz(input: {
  slug: string;
  moduleSlug: string;
  title: string;
  description: string;
  passScore: number;
  published: boolean;
  questions: { prompt: string; options: string[]; answerIndex: number; explanation: string }[];
}): Promise<string> {
  await ensureSchema();
  const id = newId('quiz');
  await exec(
    `INSERT INTO portal_quizzes
       (id, slug, module_slug, title, description, pass_score, published, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.slug,
      input.moduleSlug,
      input.title,
      input.description,
      input.passScore,
      input.published ? 1 : 0,
      nowIso(),
    ],
  );
  await replaceQuestions(id, input.questions);
  return id;
}

/** Replace every question in a quiz. Used by the editor, which sends the set. */
export async function replaceQuestions(
  quizId: string,
  questions: { prompt: string; options: string[]; answerIndex: number; explanation: string }[],
): Promise<void> {
  await ensureSchema();
  await exec('DELETE FROM portal_questions WHERE quiz_id = ?', [quizId]);

  for (const [index, question] of questions.entries()) {
    await exec(
      `INSERT INTO portal_questions
         (id, quiz_id, prompt, options_json, answer_index, explanation, sort)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        newId('q'),
        quizId,
        question.prompt,
        JSON.stringify(question.options),
        question.answerIndex,
        question.explanation,
        index,
      ],
    );
  }
}

/** Update a quiz's own fields (not its questions). */
export async function updateQuiz(
  id: string,
  input: {
    title?: string;
    description?: string;
    passScore?: number;
    published?: boolean;
    moduleSlug?: string;
  },
): Promise<void> {
  await ensureSchema();
  const sets: string[] = [];
  const params: SqlValue[] = [];

  if (input.title !== undefined) {
    sets.push('title = ?');
    params.push(input.title);
  }
  if (input.description !== undefined) {
    sets.push('description = ?');
    params.push(input.description);
  }
  if (input.passScore !== undefined) {
    sets.push('pass_score = ?');
    params.push(input.passScore);
  }
  if (input.published !== undefined) {
    sets.push('published = ?');
    params.push(input.published ? 1 : 0);
  }
  if (input.moduleSlug !== undefined) {
    sets.push('module_slug = ?');
    params.push(input.moduleSlug);
  }

  if (!sets.length) return;
  params.push(id);
  await exec(`UPDATE portal_quizzes SET ${sets.join(', ')} WHERE id = ?`, params);
}

/** Delete a quiz with its questions and attempts. */
export async function deleteQuiz(id: string): Promise<void> {
  await ensureSchema();
  await exec('DELETE FROM portal_questions WHERE quiz_id = ?', [id]);
  await exec('DELETE FROM portal_attempts WHERE quiz_id = ?', [id]);
  await exec('DELETE FROM portal_quizzes WHERE id = ?', [id]);
}

/** One quiz by id, with questions — admin only. */
export async function getQuizById(id: string): Promise<{
  quiz: Quiz | null;
  questions: QuizQuestion[];
}> {
  await ensureSchema();
  const quiz = await first<Quiz>('SELECT * FROM portal_quizzes WHERE id = ?', [id]);
  if (!quiz) return { quiz: null, questions: [] };
  const questions = await query<QuizQuestion>(
    'SELECT * FROM portal_questions WHERE quiz_id = ? ORDER BY sort, id',
    [quiz.id],
  );
  return { quiz, questions };
}

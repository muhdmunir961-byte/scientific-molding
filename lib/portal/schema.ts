/**
 * Portal schema — Cloudflare D1 (SQLite).
 *
 * ── Design notes ────────────────────────────────────────────────────────
 * · Every table is created with `IF NOT EXISTS`, so `ensureSchema()` is safe on
 *   every cold start and needs no separate migration runner.
 * · Access is expressed as an explicit window (`access_start`, `access_end`)
 *   on the user, not as a flag. An approval that never expires is a support
 *   burden; a date range is what a training provider actually sells.
 * · Status and access are separate: `approved` says who may enter, the dates
 *   say when. A member whose window has closed is still approved — history is
 *   preserved and extending access is one edit.
 * · Forum bodies, submissions and feedback are plain text and are rendered
 *   escaped by React. No HTML is stored, so there is no sanitiser to forget.
 * · Timestamps are ISO 8601 UTC strings. SQLite compares them correctly and a
 *   human can read them without a decoder.
 */
export const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS portal_users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    picture TEXT NOT NULL DEFAULT '',
    google_sub TEXT,
    role TEXT NOT NULL DEFAULT 'member',
    status TEXT NOT NULL DEFAULT 'pending',
    organisation TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    access_start TEXT,
    access_end TEXT,
    created_at TEXT NOT NULL,
    approved_at TEXT,
    approved_by TEXT,
    last_login_at TEXT
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS portal_users_email
     ON portal_users (lower(email))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS portal_users_google
     ON portal_users (google_sub) WHERE google_sub IS NOT NULL`,

  `CREATE TABLE IF NOT EXISTS portal_login_codes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS portal_login_codes_user
     ON portal_login_codes (user_id, created_at)`,

  `CREATE TABLE IF NOT EXISTS portal_documents (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    module_slug TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    file_url TEXT NOT NULL DEFAULT '',
    file_type TEXT NOT NULL DEFAULT '',
    version TEXT NOT NULL DEFAULT '1.0',
    published INTEGER NOT NULL DEFAULT 1,
    sort INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS portal_documents_kind
     ON portal_documents (kind, module_slug, sort)`,

  `CREATE TABLE IF NOT EXISTS portal_posts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    module_slug TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'general',
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    pinned INTEGER NOT NULL DEFAULT 0,
    locked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS portal_posts_created
     ON portal_posts (pinned DESC, created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS portal_replies (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS portal_replies_post
     ON portal_replies (post_id, created_at)`,

  `CREATE TABLE IF NOT EXISTS portal_jobs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    company TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    employment_type TEXT NOT NULL DEFAULT 'Full-time',
    description TEXT NOT NULL DEFAULT '',
    apply_url TEXT NOT NULL DEFAULT '',
    contact_email TEXT NOT NULL DEFAULT '',
    module_slug TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    closes_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS portal_jobs_status
     ON portal_jobs (status, created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS portal_submissions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    module_slug TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    file_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'submitted',
    score INTEGER,
    feedback TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    reviewed_at TEXT,
    reviewed_by TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS portal_submissions_user
     ON portal_submissions (user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS portal_submissions_status
     ON portal_submissions (status, created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS portal_quizzes (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL,
    module_slug TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    pass_score INTEGER NOT NULL DEFAULT 70,
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS portal_quizzes_slug
     ON portal_quizzes (slug)`,

  `CREATE TABLE IF NOT EXISTS portal_questions (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL,
    prompt TEXT NOT NULL,
    options_json TEXT NOT NULL,
    answer_index INTEGER NOT NULL,
    explanation TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS portal_questions_quiz
     ON portal_questions (quiz_id, sort)`,

  `CREATE TABLE IF NOT EXISTS portal_attempts (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    score INTEGER NOT NULL,
    total INTEGER NOT NULL,
    passed INTEGER NOT NULL,
    answers_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS portal_attempts_user
     ON portal_attempts (user_id, created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS portal_progress (
    user_id TEXT NOT NULL,
    item_type TEXT NOT NULL,
    item_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, item_type, item_id)
  )`,

  `CREATE TABLE IF NOT EXISTS portal_audit (
    id TEXT PRIMARY KEY,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS portal_audit_created
     ON portal_audit (created_at DESC)`,
] as const;

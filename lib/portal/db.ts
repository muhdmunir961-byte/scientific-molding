/**
 * Cloudflare D1 datastore client (HTTP API).
 *
 * ── Why D1 and not a JSON file or Postgres ──────────────────────────────
 * The portal stores members, approvals, forum threads, submissions and quiz
 * attempts. None of that can live on the container's filesystem: Coolify
 * rebuilds the image on every push and the data would vanish. The site already
 * depends on Cloudflare (R2 for images, DNS for the domain), so D1 adds no new
 * account, no server to patch and no backup routine to invent.
 *
 * ── Why raw SQL rather than an ORM ──────────────────────────────────────
 * The queries are a handful of statements over eight tables. An ORM would add
 * a dependency, a build step and a migration tool for something this size, and
 * the project rule is no new dependency without a reason that survives being
 * written down.
 *
 * ── Failure behaviour ───────────────────────────────────────────────────
 * Every helper throws `PortalDbError` when the datastore is unreachable or a
 * statement fails. Route handlers map that to a 503 with a plain message, so a
 * misconfigured token is visible rather than silently returning empty lists.
 */

import { d1Config, isPortalDbConfigured } from './config';
import { SCHEMA_STATEMENTS } from './schema';

const API_BASE = 'https://api.cloudflare.com/client/v4';

/** Raised when D1 is unconfigured, unreachable or rejects a statement. */
export class PortalDbError extends Error {
  readonly status = 503;

  constructor(message: string) {
    super(message);
    this.name = 'PortalDbError';
  }
}

/** SQL value types D1 accepts as bound parameters. */
export type SqlValue = string | number | null;

interface D1Result {
  success?: boolean;
  results?: unknown[];
  error?: string;
}

interface D1Envelope {
  success: boolean;
  errors?: { message?: string }[];
  result?: D1Result[];
}

/** Run one D1 request against the `query` endpoint. */
async function request(
  body: unknown,
): Promise<D1Envelope> {
  if (!isPortalDbConfigured()) {
    throw new PortalDbError(
      'The portal datastore is not configured (PORTAL_D1_ACCOUNT_ID, PORTAL_D1_DATABASE_ID, PORTAL_D1_TOKEN).',
    );
  }

  const { accountId, databaseId, token } = d1Config();

  let response: Response;
  try {
    response = await fetch(
      `${API_BASE}/accounts/${accountId}/d1/database/${databaseId}/query`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        cache: 'no-store',
      },
    );
  } catch {
    throw new PortalDbError('The portal datastore could not be reached.');
  }

  const json = (await response.json().catch(() => null)) as D1Envelope | null;

  if (!json) {
    throw new PortalDbError(`The portal datastore returned ${response.status}.`);
  }

  if (!json.success) {
    const detail = json.errors?.[0]?.message ?? `HTTP ${response.status}`;
    throw new PortalDbError(`The portal datastore rejected the request: ${detail}`);
  }

  return json;
}

/**
 * Run a query and return its rows.
 * @param sql statement with `?` placeholders
 * @param params bound values, in order
 */
export async function query<T>(
  sql: string,
  params: SqlValue[] = [],
): Promise<T[]> {
  const json = await request({ sql, params });
  const result = json.result?.[0];

  if (!result || result.success === false) {
    throw new PortalDbError(result?.error ?? 'The portal datastore rejected the query.');
  }

  return (result.results ?? []) as T[];
}

/** Run a query and return the first row, or null. */
export async function first<T>(
  sql: string,
  params: SqlValue[] = [],
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

/** Run a write statement and return nothing. */
export async function exec(sql: string, params: SqlValue[] = []): Promise<void> {
  await query(sql, params);
}

/**
 * Run several statements in one D1 batch (one transaction).
 * @param statements SQL + params pairs
 */
export async function batch(
  statements: { sql: string; params?: SqlValue[] }[],
): Promise<void> {
  if (statements.length === 0) return;

  const json = await request({
    batch: statements.map((s) => ({ sql: s.sql, params: s.params ?? [] })),
  });

  for (const result of json.result ?? []) {
    if (result.success === false) {
      throw new PortalDbError(result.error ?? 'A portal datastore statement failed.');
    }
  }
}

let schemaReady: Promise<void> | null = null;

/**
 * Create the portal tables on first use.
 *
 * Every statement is `IF NOT EXISTS`, so this is safe to run on every cold
 * start and safe to run concurrently: D1 serialises them. The promise is
 * memoised per process so a busy minute does not re-run eight DDL statements
 * on every request.
 */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = batch(SCHEMA_STATEMENTS.map((sql) => ({ sql }))).catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

/** Random, sortable-enough identifier. */
export function newId(prefix: string): string {
  const random = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  return `${prefix}_${random}`;
}

/** Current timestamp, ISO 8601 UTC. */
export function nowIso(): string {
  return new Date().toISOString();
}

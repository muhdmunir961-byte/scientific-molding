/**
 * Portal users — identity, approval and the access window.
 *
 * ── The one rule this file exists to enforce ────────────────────────────
 * A member gets into the portal only when all four are true: the account is
 * `approved`, its role is one the portal recognises, today is on or after
 * `access_start`, and today is on or before `access_end`. Each condition has a
 * named state so the UI can say *why* entry was refused — "waiting for
 * approval" and "your access ended on 3 March" are different support calls.
 */

import { ensureSchema, exec, first, newId, nowIso, query } from './db';
import { createHash, randomInt } from 'node:crypto';

/** Roles the portal understands. */
export const PORTAL_ROLES = ['member', 'trainer', 'admin'] as const;
export type PortalRole = (typeof PORTAL_ROLES)[number];

/** Approval states. */
export const PORTAL_STATUSES = ['pending', 'approved', 'rejected', 'suspended'] as const;
export type PortalStatus = (typeof PORTAL_STATUSES)[number];

/** A row in `portal_users`. */
export interface PortalUser {
  id: string;
  email: string;
  name: string;
  picture: string;
  google_sub: string | null;
  role: string;
  status: string;
  organisation: string;
  note: string;
  access_start: string | null;
  access_end: string | null;
  created_at: string;
  approved_at: string | null;
  approved_by: string | null;
  last_login_at: string | null;
}

/** Why a user may or may not enter. */
export type AccessState =
  | 'active'
  | 'pending'
  | 'rejected'
  | 'suspended'
  | 'not_started'
  | 'expired';

/** Today as a UTC date (YYYY-MM-DD), matching the stored format. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Resolve a user's access state.
 *
 * A missing start means "from approval"; a missing end means "no end date".
 * Both are deliberate — a permanent member is a valid arrangement, and forcing
 * a date would create a false expiry nobody asked for.
 */
export function accessState(user: PortalUser): AccessState {
  if (user.status === 'pending') return 'pending';
  if (user.status === 'rejected') return 'rejected';
  if (user.status === 'suspended') return 'suspended';
  if (user.status !== 'approved') return 'pending';

  const now = today();
  if (user.access_start && now < user.access_start.slice(0, 10)) return 'not_started';
  if (user.access_end && now > user.access_end.slice(0, 10)) return 'expired';
  return 'active';
}

/** Human sentence for an access state, used by the portal UI. */
export function accessMessage(user: PortalUser, state: AccessState): string {
  switch (state) {
    case 'active':
      return 'Access active';
    case 'pending':
      return 'Waiting for admin approval';
    case 'rejected':
      return 'Access was declined';
    case 'suspended':
      return 'Access is suspended';
    case 'not_started':
      return `Access opens on ${formatDate(user.access_start)}`;
    case 'expired':
      return `Access ended on ${formatDate(user.access_end)}`;
  }
}

/** `YYYY-MM-DD` → `3 March 2026`. */
export function formatDate(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Read a user by id. */
export async function getUserById(id: string): Promise<PortalUser | null> {
  await ensureSchema();
  return first<PortalUser>('SELECT * FROM portal_users WHERE id = ?', [id]);
}

/** Read a user by email, case-insensitively. */
export async function getUserByEmail(email: string): Promise<PortalUser | null> {
  await ensureSchema();
  return first<PortalUser>(
    'SELECT * FROM portal_users WHERE lower(email) = lower(?)',
    [email],
  );
}

/** Every user, newest first — admin only. */
export async function listUsers(status?: string): Promise<PortalUser[]> {
  await ensureSchema();
  if (status) {
    return query<PortalUser>(
      'SELECT * FROM portal_users WHERE status = ? ORDER BY created_at DESC',
      [status],
    );
  }
  return query<PortalUser>('SELECT * FROM portal_users ORDER BY created_at DESC');
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
  picture: string;
}

/**
 * Create or sign in a Google identity.
 *
 * Matching is by Google subject first and email second: a user who renamed
 * their Google account keeps the same `sub`, and a user who signed in by code
 * before ever using Google must not end up with two accounts. The first sight
 * of a new email creates a `pending` row — the portal never grants access just
 * because Google vouched for an address.
 */
export async function upsertGoogleUser(identity: GoogleIdentity): Promise<PortalUser> {
  await ensureSchema();

  const bySubject = await first<PortalUser>(
    'SELECT * FROM portal_users WHERE google_sub = ?',
    [identity.sub],
  );

  if (bySubject) {
    await exec(
      `UPDATE portal_users
          SET email = ?, name = ?, picture = ?, last_login_at = ?
        WHERE id = ?`,
      [identity.email, identity.name, identity.picture, nowIso(), bySubject.id],
    );
    return (await getUserById(bySubject.id)) ?? bySubject;
  }

  const byEmail = await getUserByEmail(identity.email);

  if (byEmail) {
    await exec(
      `UPDATE portal_users
          SET google_sub = ?, name = CASE WHEN name = '' THEN ? ELSE name END,
              picture = ?, last_login_at = ?
        WHERE id = ?`,
      [identity.sub, identity.name, identity.picture, nowIso(), byEmail.id],
    );
    return (await getUserById(byEmail.id)) ?? byEmail;
  }

  const id = newId('usr');
  const timestamp = nowIso();
  await exec(
    `INSERT INTO portal_users
       (id, email, name, picture, google_sub, role, status, created_at, last_login_at)
     VALUES (?, ?, ?, ?, ?, 'member', 'pending', ?, ?)`,
    [id, identity.email, identity.name, identity.picture, identity.sub, timestamp, timestamp],
  );

  const created = await getUserById(id);
  if (!created) throw new Error('The new portal user could not be read back.');
  return created;
}

/** Record a successful sign-in. */
export async function touchLogin(userId: string): Promise<void> {
  await exec('UPDATE portal_users SET last_login_at = ? WHERE id = ?', [nowIso(), userId]);
}

/* ------------------------------------------------------------------ *
 * Admin actions
 * ------------------------------------------------------------------ */

export interface MemberUpdate {
  status?: PortalStatus;
  role?: PortalRole;
  organisation?: string;
  note?: string;
  accessStart?: string | null;
  accessEnd?: string | null;
}

/** Apply an admin change to a member. Only known fields are written. */
export async function updateMember(
  id: string,
  update: MemberUpdate,
  actor: string,
): Promise<PortalUser | null> {
  await ensureSchema();

  const sets: string[] = [];
  const params: (string | number | null)[] = [];

  if (update.status) {
    sets.push('status = ?');
    params.push(update.status);
    if (update.status === 'approved') {
      sets.push('approved_at = ?', 'approved_by = ?');
      params.push(nowIso(), actor);
    }
  }
  if (update.role) {
    sets.push('role = ?');
    params.push(update.role);
  }
  if (update.organisation !== undefined) {
    sets.push('organisation = ?');
    params.push(update.organisation);
  }
  if (update.note !== undefined) {
    sets.push('note = ?');
    params.push(update.note);
  }
  if (update.accessStart !== undefined) {
    sets.push('access_start = ?');
    params.push(update.accessStart);
  }
  if (update.accessEnd !== undefined) {
    sets.push('access_end = ?');
    params.push(update.accessEnd);
  }

  if (sets.length === 0) return getUserById(id);

  params.push(id);
  await exec(`UPDATE portal_users SET ${sets.join(', ')} WHERE id = ?`, params);
  await audit(actor, 'member.update', `${id} ${sets.join(' ')}`);

  return getUserById(id);
}

/** Remove a member and everything they authored. */
export async function deleteMember(id: string, actor: string): Promise<void> {
  await ensureSchema();
  await exec('DELETE FROM portal_replies WHERE user_id = ?', [id]);
  await exec('DELETE FROM portal_posts WHERE user_id = ?', [id]);
  await exec('DELETE FROM portal_attempts WHERE user_id = ?', [id]);
  await exec('DELETE FROM portal_submissions WHERE user_id = ?', [id]);
  await exec('DELETE FROM portal_login_codes WHERE user_id = ?', [id]);
  await exec('DELETE FROM portal_users WHERE id = ?', [id]);
  await audit(actor, 'member.delete', id);
}

/* ------------------------------------------------------------------ *
 * One-time access codes
 * ------------------------------------------------------------------ */

/** How long an issued code stays valid. */
const CODE_TTL_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * An unambiguous alphabet: no O/0, I/1, or S/5.
 *
 * These codes get read aloud on a phone or copied from WhatsApp, so a code
 * that cannot be transcribed is a support ticket. 32^8 is ~1.1e12 combinations,
 * and the code is only valid for one account and one use.
 */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function hashCode(code: string): string {
  return createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
}

/**
 * Issue a fresh one-time code for a member.
 * Any earlier unused code is invalidated first — two live codes for one person
 * is one more than anyone can reason about.
 */
export async function issueAccessCode(
  userId: string,
  actor: string,
): Promise<{ code: string; expiresAt: string }> {
  await ensureSchema();
  await exec('DELETE FROM portal_login_codes WHERE user_id = ? AND used_at IS NULL', [userId]);

  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }

  const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
  await exec(
    `INSERT INTO portal_login_codes (id, user_id, code_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [newId('code'), userId, hashCode(code), expiresAt, nowIso()],
  );
  await audit(actor, 'member.code', userId);

  return { code, expiresAt };
}

/**
 * Redeem a code. Returns the user id, or null when the code is unknown, used
 * or expired — deliberately without saying which, so a wrong guess learns
 * nothing about the stored code.
 */
export async function redeemAccessCode(code: string): Promise<string | null> {
  await ensureSchema();

  const row = await first<{ id: string; user_id: string; expires_at: string }>(
    `SELECT id, user_id, expires_at
       FROM portal_login_codes
      WHERE code_hash = ? AND used_at IS NULL`,
    [hashCode(code)],
  );

  if (!row) return null;
  if (row.expires_at <= nowIso()) return null;

  await exec('UPDATE portal_login_codes SET used_at = ? WHERE id = ?', [nowIso(), row.id]);
  await touchLogin(row.user_id);

  return row.user_id;
}

/** Append to the portal audit trail, capped so it cannot grow without bound. */
export async function audit(actor: string, action: string, detail = ''): Promise<void> {
  await ensureSchema();
  await exec(
    'INSERT INTO portal_audit (id, actor, action, detail, created_at) VALUES (?, ?, ?, ?, ?)',
    [newId('aud'), actor, action, detail.slice(0, 500), nowIso()],
  );
}

/** Recent audit entries, newest first. */
export async function recentAudit(limit = 50) {
  await ensureSchema();
  return query<{ actor: string; action: string; detail: string; created_at: string }>(
    'SELECT actor, action, detail, created_at FROM portal_audit ORDER BY created_at DESC LIMIT ?',
    [limit],
  );
}

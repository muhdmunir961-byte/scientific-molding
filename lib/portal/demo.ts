/**
 * Demo sign-in — the admin password opens the portal, when explicitly enabled.
 *
 * ── Why this exists ─────────────────────────────────────────────────────
 * Setting the portal up end to end (approvals, submissions, quiz marking,
 * forum moderation) is much faster when the person doing it does not have to
 * issue themselves an access code for every session. This lets the trainer use
 * the admin password they already have.
 *
 * ── Why it is gated by an environment variable ──────────────────────────
 * A password that opens both the admin panel and a member account is a larger
 * blast radius: any leak reaches member data as well. `PORTAL_DEMO_LOGIN=1`
 * turns it on deliberately, and removing the variable turns it off without a
 * code change. Production can run with it off once setup is finished.
 *
 * The account it signs into is a normal member row (`demo@scientificmoldings.com`)
 * with a long access window, so the session shows exactly what a real member
 * sees — no separate "demo mode" branches in the pages themselves.
 */

import { ensureSchema, exec, first } from './db';
import { isDemoLoginEnabled } from './config';

/** Fixed id so the demo row is easy to find and remove. */
const DEMO_USER_ID = 'usr_demo_member';
const DEMO_EMAIL = 'demo@scientificmoldings.com';

export interface DemoUser {
  id: string;
  email: string;
}

/**
 * Create or refresh the demo member.
 *
 * The window is extended on every sign-in so a demo from last month does not
 * suddenly land on "access ended" and look like a bug.
 */
export async function ensureDemoUser(): Promise<DemoUser> {
  await ensureSchema();

  const existing = await first<{ id: string }>('SELECT id FROM portal_users WHERE id = ?', [
    DEMO_USER_ID,
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10);

  if (existing) {
    await exec(
      `UPDATE portal_users
          SET email = ?, name = 'Demo Member', role = 'member', status = 'approved',
              access_start = ?, access_end = ?, last_login_at = ?
        WHERE id = ?`,
      [DEMO_EMAIL, today, end, new Date().toISOString(), DEMO_USER_ID],
    );
    return { id: DEMO_USER_ID, email: DEMO_EMAIL };
  }

  await exec(
    `INSERT INTO portal_users
       (id, email, name, role, status, access_start, access_end, created_at, approved_at, approved_by, last_login_at)
     VALUES (?, ?, 'Demo Member', 'member', 'approved', ?, ?, ?, ?, 'admin', ?)`,
    [
      DEMO_USER_ID,
      DEMO_EMAIL,
      today,
      end,
      new Date().toISOString(),
      new Date().toISOString(),
      new Date().toISOString(),
    ],
  );

  return { id: DEMO_USER_ID, email: DEMO_EMAIL };
}

export { isDemoLoginEnabled };

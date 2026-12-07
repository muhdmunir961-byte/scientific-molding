/**
 * Clients — the store behind `/admin/clients`.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THIS EXISTS
 *
 *  The client wall shipped as a JSON file with no editor, so the only list of
 *  named customers on the site could be changed by a developer with git access.
 *  That is the wrong place for a commercial claim: the trainer is the only
 *  person who knows which companies can be named, and they do not write JSON.
 *
 *  The file is still the source of truth — a commit is the audit trail for "when
 *  did we start claiming this client" — but it is now written by the panel
 *  through the same GitHub path the gallery and the images already use.
 *
 *  ── Why a logo is optional per client ───────────────────────────────────
 *  A name in type is a factual statement. A company's mark is a licence, and
 *  displaying one without written permission is a trademark problem the project
 *  cannot carry. So the field exists, the panel warns about it, and the empty
 *  value is the normal state.
 * ════════════════════════════════════════════════════════════════════════
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { gitConfig, isGitConfigured } from './config';

/** Repo-relative path, for the GitHub API. */
export const CLIENTS_PATH = 'content/clients.json';

const CONTENT_ROOT = join(process.cwd(), 'content');

/** One company, as stored. */
export interface ClientRecord {
  readonly name: string;
  readonly sector: string;
  readonly modules: string;
  readonly logo: string;
}

export interface SaveResult {
  readonly storage: 'git' | 'local';
  readonly commit?: string;
  readonly message: string;
}

/** The comment that ships at the top of the file. */
const FILE_COMMENT =
  "Companies the trainer has delivered training to. Written by the admin panel at /admin/clients. Add only a name you can evidence - a signed proposal, an invoice, or a participant list. A named client is a claim, and an invented list is the fastest way to lose the credibility the section exists to build. `logo` must stay empty unless you hold written permission to display that company's mark.";

/**
 * Read the stored list.
 *
 * A malformed file returns an empty list rather than throwing: the panel must
 * open even when the file it is about to fix is broken.
 * @returns {Promise<ClientRecord[]>}
 */
export async function readClients(): Promise<ClientRecord[]> {
  try {
    const raw = await readFile(join(CONTENT_ROOT, 'clients.json'), 'utf8');
    const parsed = JSON.parse(raw) as { clients?: Partial<ClientRecord>[] };
    return (parsed.clients ?? [])
      .map((entry) => ({
        name: String(entry?.name ?? '').trim(),
        sector: String(entry?.sector ?? '').trim(),
        modules: String(entry?.modules ?? '').trim(),
        logo: String(entry?.logo ?? '').trim(),
      }))
      .filter((entry) => entry.name !== '');
  } catch {
    return [];
  }
}

/**
 * Render the file.
 *
 * Keys are written in a fixed order so a diff reads as the change rather than as
 * a reshuffle, and the comment is regenerated every save so it cannot be lost by
 * editing the file in the panel.
 * @param {readonly ClientRecord[]} clients
 * @returns {string}
 */
export function renderClients(clients: readonly ClientRecord[]): string {
  return `${JSON.stringify({ $comment: FILE_COMMENT, clients }, null, 2)}\n`;
}

/**
 * Replace the whole list, then commit or write locally.
 *
 * The list is small and the panel always holds all of it, so a whole-file write
 * is simpler than a merge — and it is the operation the operator means: "this is
 * the list".
 * @param {readonly ClientRecord[]} clients
 * @returns {Promise<SaveResult>}
 */
export async function saveClients(clients: readonly ClientRecord[]): Promise<SaveResult> {
  const source = renderClients(clients);

  if (isGitConfigured()) {
    const { token, repo, branch } = gitConfig();
    const url = `https://api.github.com/repos/${repo}/contents/${CLIENTS_PATH}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'smts-admin',
    };

    let existingSha: string | undefined;
    const head = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, { headers });
    if (head.ok) existingSha = ((await head.json()) as { sha?: string }).sha;

    const response = await fetch(url, {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `clients: ${clients.length} named compan${clients.length === 1 ? 'y' : 'ies'} from admin panel`,
        content: Buffer.from(source, 'utf8').toString('base64'),
        branch,
        ...(existingSha ? { sha: existingSha } : {}),
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`GitHub commit failed (${response.status}). ${detail.slice(0, 200)}`);
    }

    /*
     * Write the file here as well as committing it.
     *
     * The panel READS this file from the running container, and a commit only
     * changes the repository. Without this line a save looked like it had been
     * undone: the PUT returned ok, the operator hit refresh, and the old list
     * came back because the container's copy was never touched. The next deploy
     * replaces the file with the identical committed content, so writing it
     * twice is harmless — and it is the difference between "saved" and "did not
     * save" in the only view the operator has.
     */
    await mkdir(CONTENT_ROOT, { recursive: true });
    await writeFile(join(CONTENT_ROOT, 'clients.json'), source, 'utf8');

    return {
      storage: 'git',
      commit: ((await response.json()) as { commit?: { sha?: string } }).commit?.sha ?? '',
      message: `Committed to ${repo}. The site redeploys automatically.`,
    };
  }

  await mkdir(CONTENT_ROOT, { recursive: true });
  await writeFile(join(CONTENT_ROOT, 'clients.json'), source, 'utf8');

  return {
    storage: 'local',
    message:
      'Saved to the local filesystem only. Set GITHUB_TOKEN and GITHUB_REPO for this to reach production.',
  };
}

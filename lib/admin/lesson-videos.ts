/**
 * Lesson videos — attach a YouTube id to a lesson from the admin panel.
 *
 * ── Why this commits to git instead of writing to D1 ────────────────────
 * The curriculum is authored content, versioned with the code, and every page
 * that renders a lesson reads it at build time. A video id in the datastore
 * would make the lesson page dynamic for everyone and split one fact across two
 * stores. Committing to `content/portal/videos.json` keeps the curriculum in one
 * place and gives the trainer an audit trail of what was attached when.
 *
 * It reuses the same GitHub commit path the content editor already uses, so
 * there is one way a panel change reaches production.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { gitConfig, isGitConfigured } from '@/lib/admin/config';

/** Path in the repository. */
const VIDEOS_PATH = 'content/portal/videos.json';

interface VideosFile {
  videos: Record<string, string>;
}

/** Read the committed file from the running container. */
export async function readVideos(): Promise<Record<string, string>> {
  try {
    const raw = await readFile(join(process.cwd(), VIDEOS_PATH), 'utf8');
    return (JSON.parse(raw) as VideosFile).videos ?? {};
  } catch {
    return {};
  }
}

/** Extract a YouTube id from a bare id or any common URL shape. */
export function parseYouTubeId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;

  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;

  const patterns = [
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})/,
    /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/,
  ];

  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match?.[1]) return match[1];
  }

  return null;
}

/**
 * Write the whole video map.
 * @param videos `<module>/<lesson>` → YouTube id
 */
export async function saveVideos(videos: Record<string, string>): Promise<{ storage: 'git' | 'local'; message: string }> {
  const source = `${JSON.stringify(
    {
      $comment:
        'YouTube ids for lessons, keyed <module-slug>/<lesson-slug>. The admin panel writes this file through the GitHub content API, so a video can be attached without editing code. Empty means no video yet and the lesson shows its reading only.',
      videos,
    },
    null,
    2,
  )}\n`;

  if (isGitConfigured()) {
    const { repo, branch, token } = gitConfig();
    const url = `https://api.github.com/repos/${repo}/contents/${VIDEOS_PATH}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
    };

    let sha: string | undefined;
    const head = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, { headers });
    if (head.ok) {
      sha = ((await head.json()) as { sha?: string }).sha;
    }

    const response = await fetch(url, {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'portal: update lesson videos from admin panel',
        content: Buffer.from(source, 'utf8').toString('base64'),
        branch,
        ...(sha ? { sha } : {}),
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`GitHub commit failed (${response.status}). ${detail.slice(0, 200)}`);
    }

    return {
      storage: 'git',
      message: `Saved to ${repo}. The site redeploys automatically.`,
    };
  }

  return {
    storage: 'local',
    message:
      'GITHUB_TOKEN and GITHUB_REPO are not set, so this was not committed and will not reach production.',
  };
}

/**
 * Lesson videos — the STORE. Server only.
 *
 * Reads and commits `content/portal/videos.json`. Everything a page or a client
 * component needs without touching the filesystem lives in `video-frame.ts`,
 * because importing this module from a page's graph makes Turbopack fail the
 * build ("does not support external modules (request: node:fs/promises)").
 *
 * ── Why a video is more than an id ──────────────────────────────────────
 * The first version stored `<module>/<lesson>` → YouTube id. That plays a video
 * and does not make a course look like a course: a 4:3 screen recording
 * letterboxes inside a 16:9 player, a vertical phone clip pillarboxes, and one
 * lesson ends up looking small beside another. So the stored value carries the
 * frame as well — see `LessonVideo`.
 *
 * ── Why this file is committed rather than stored in D1 ─────────────────
 * The curriculum is authored content, versioned with the code and read at build
 * time. A video setting in the datastore would make every lesson page dynamic
 * for everyone and split one fact across two stores.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { gitConfig, isGitConfigured } from '@/lib/admin/config';

import { normaliseVideo, type LessonVideo } from './video-frame';

export type { LessonVideo, VideoShape } from './video-frame';
export { EMPTY_VIDEO, SHAPE_RATIO, embedUrl, parseYouTubeId } from './video-frame';

/** Path in the repository. */
const VIDEOS_PATH = 'content/portal/videos.json';

/** Read the committed file from the running container. */
export async function readVideos(): Promise<Record<string, LessonVideo>> {
  try {
    const raw = await readFile(join(process.cwd(), VIDEOS_PATH), 'utf8');
    const parsed = JSON.parse(raw) as { videos?: Record<string, unknown> };
    const out: Record<string, LessonVideo> = {};
    for (const [key, value] of Object.entries(parsed.videos ?? {})) {
      out[key] = normaliseVideo(value);
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Write the whole video map.
 * @param videos `<module>/<lesson>` → LessonVideo
 */
export async function saveVideos(
  videos: Record<string, LessonVideo>,
): Promise<{ storage: 'git' | 'local'; message: string }> {
  /*
   * Sorted keys, so a diff of this file reads as the change that was made rather
   * than as a reshuffle of the whole object.
   */
  const sorted: Record<string, LessonVideo> = {};
  for (const key of Object.keys(videos).sort()) {
    const value = videos[key];
    if (value) sorted[key] = value;
  }

  const source = `${JSON.stringify(
    {
      $comment:
        'Lesson videos, keyed <module-slug>/<lesson-slug>. Written by the admin panel through the GitHub content API. `shape` and `focus` frame the video inside the lesson page (YouTube cannot crop an embed); `start` and `end` trim it. An absent key means the lesson has no video and shows its reading only.',
      videos: sorted,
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

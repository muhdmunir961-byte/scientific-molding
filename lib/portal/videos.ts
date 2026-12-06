/**
 * Lesson videos — the store, the shape, and the embed URL.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY A VIDEO IS MORE THAN AN ID
 *
 *  The first version of this stored `<module>/<lesson>` → YouTube id. That is
 *  enough to play a video and not enough to make a course look like a course:
 *  a 4:3 screen recording letterboxes inside a 16:9 player, a vertical phone
 *  clip pillarboxes, and the lesson page ends up with one full frame beside one
 *  that looks small and off-centre.
 *
 *  So the stored value carries the frame as well:
 *
 *    shape   which aspect the player box takes (16:9, 4:3, 1:1, 9:16)
 *    start   seconds to begin at, to trim the dead head
 *    end     seconds to stop at, to trim the tail
 *    focusX  where the picture sits horizontally when the frame is narrower
 *    focusY  the same vertically
 *
 *  `shape` and `focus` are the crop. YouTube cannot crop an embed, so the frame
 *  is made the shape of the content and the content is positioned inside it —
 *  which is exactly what a manual crop does, and what keeps every lesson page
 *  looking deliberate instead of assembled.
 *
 *  ── Why this file is committed rather than stored in D1 ────────────────
 *  The curriculum is authored content, versioned with the code, and read at
 *  build time. A video setting in the datastore would make every lesson page
 *  dynamic for everyone, and would split one fact across two stores. Committing
 *  to `content/portal/videos.json` keeps the course in one place and leaves an
 *  audit trail of what was attached when.
 * ════════════════════════════════════════════════════════════════════════
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { gitConfig, isGitConfigured } from '@/lib/admin/config';

/** Path in the repository. */
const VIDEOS_PATH = 'content/portal/videos.json';

/** The four frame shapes a lesson video can play in. */
export type VideoShape = '16:9' | '4:3' | '1:1' | '9:16';

/** One lesson's video, as stored. */
export interface LessonVideo {
  /** YouTube id. Empty string means "no video". */
  id: string;
  /** Frame shape. */
  shape: VideoShape;
  /** Seconds to start at. */
  start: number;
  /** Seconds to stop at; `0` plays to the end. */
  end: number;
  /** Horizontal focus, 0–100. */
  focusX: number;
  /** Vertical focus, 0–100. */
  focusY: number;
}

/** The ratio each shape plays at, for `aspect-ratio` and for the preview. */
export const SHAPE_RATIO: Record<VideoShape, number> = {
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '1:1': 1,
  '9:16': 9 / 16,
};

/** A video with nothing set. */
export const EMPTY_VIDEO: LessonVideo = {
  id: '',
  shape: '16:9',
  start: 0,
  end: 0,
  focusX: 50,
  focusY: 50,
};

/** Coerce stored JSON into a complete value. */
function normalise(raw: unknown): LessonVideo {
  if (typeof raw === 'string') {
    // The first file shape was `key -> id`. Read it rather than migrate: an
    // older commit must not make a lesson lose its video.
    return { ...EMPTY_VIDEO, id: raw };
  }
  if (raw === null || typeof raw !== 'object') return { ...EMPTY_VIDEO };

  const source = raw as Record<string, unknown>;
  const num = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const shape = source.shape;
  const isShape = shape === '16:9' || shape === '4:3' || shape === '1:1' || shape === '9:16';

  return {
    id: typeof source.id === 'string' ? source.id : '',
    shape: isShape ? shape : '16:9',
    start: Math.max(0, Math.round(num(source.start, 0))),
    end: Math.max(0, Math.round(num(source.end, 0))),
    focusX: Math.min(100, Math.max(0, num(source.focusX, 50))),
    focusY: Math.min(100, Math.max(0, num(source.focusY, 50))),
  };
}

/** Read the committed file from the running container. */
export async function readVideos(): Promise<Record<string, LessonVideo>> {
  try {
    const raw = await readFile(join(process.cwd(), VIDEOS_PATH), 'utf8');
    const parsed = JSON.parse(raw) as { videos?: Record<string, unknown> };
    const out: Record<string, LessonVideo> = {};
    for (const [key, value] of Object.entries(parsed.videos ?? {})) {
      out[key] = normalise(value);
    }
    return out;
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
    /youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]{11})/,
  ];

  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match?.[1]) return match[1];
  }

  return null;
}

/**
 * The embed URL for a lesson video.
 *
 * `start` and `end` are passed to YouTube rather than trimmed locally, so the
 * player's own scrubber still reflects the real video and a member can rewind
 * past the trim if they want to. `rel=0` keeps the end screen to this channel
 * rather than to whatever YouTube feels like promoting.
 *
 * @param {LessonVideo} video
 * @returns {string} the iframe src, or '' when there is no video
 */
export function embedUrl(video: LessonVideo): string {
  if (!video.id) return '';
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
  });
  if (video.start > 0) params.set('start', String(video.start));
  if (video.end > video.start) params.set('end', String(video.end));
  return `https://www.youtube-nocookie.com/embed/${video.id}?${params.toString()}`;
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

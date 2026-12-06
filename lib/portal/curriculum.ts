/**
 * Course curriculum — lessons, in order, per module.
 *
 * ── Why this lives beside the module copy, not in the datastore ─────────
 * The curriculum is authored content, versioned with the code: a lesson that
 * changes should be reviewable in a diff. The datastore holds member state
 * (progress, submissions, quiz attempts) and trainer-authored records (job
 * sheets, videos). Mixing the two would mean the course structure could drift
 * silently between environments.
 *
 * Video ids are an exception in spirit: the trainer sets them from the admin
 * panel. They are stored in `content/portal/videos.json`, which the admin panel
 * writes, so a video can be attached without a deploy.
 */

import lessonsRaw from '@/content/portal/lessons.json';
import videosRaw from '@/content/portal/videos.json';
import { EMPTY_VIDEO, type LessonVideo } from './video-frame';

export type LessonType = 'reading' | 'video' | 'practical';

export interface LessonSection {
  heading: string;
  body: string;
}

export interface Lesson {
  slug: string;
  title: string;
  minutes: number;
  type: LessonType;
  summary: string;
  videoId: string;
  /** The frame and trim, when a video is attached. Optional: the authored
   *  JSON has no video, so a lesson literally may not have one. */
  video?: LessonVideo;
  sections: LessonSection[];
  keyPoints: string[];
  task: { title: string; detail: string };
}

export interface ModuleCurriculum {
  slug: string;
  intro: string;
  lessons: Lesson[];
}

interface LessonsFile {
  modules: ModuleCurriculum[];
}

interface VideosFile {
  videos: Record<string, string | LessonVideo>;
}

const FILE = lessonsRaw as unknown as LessonsFile;
const VIDEOS = (videosRaw as VideosFile).videos ?? {};

/**
 * Normalise a stored video entry.
 *
 * `videos.json` started as `key -> id` and now carries the frame as well. Both
 * shapes are read, so a lesson attached before the frame existed keeps playing
 * instead of losing its video on the next deploy.
 * @param {string|LessonVideo|undefined} entry
 * @returns {LessonVideo}
 */
function videoFor(entry: string | LessonVideo | undefined): LessonVideo {
  if (typeof entry === 'string') return { ...EMPTY_VIDEO, id: entry };
  if (!entry || typeof entry !== 'object') return { ...EMPTY_VIDEO };
  return { ...EMPTY_VIDEO, ...entry };
}

/**
 * Curriculum for one module, with any admin-set video id applied.
 *
 * The key is `<module>/<lesson>`, so one file can hold every video without a
 * nested shape the admin panel would have to understand.
 */
export function curriculumFor(slug: string): ModuleCurriculum | null {
  const found = FILE.modules.find((entry) => entry.slug === slug);
  if (!found) return null;

  return {
    ...found,
    lessons: found.lessons.map((lesson) => ({
      ...lesson,
      videoId: videoFor(VIDEOS[`${slug}/${lesson.slug}`]).id || lesson.videoId || '',
      video: videoFor(VIDEOS[`${slug}/${lesson.slug}`]),
    })),
  };
}

/** One lesson plus the module it belongs to. */
export function findLesson(
  moduleSlug: string,
  lessonSlug: string,
): { module: ModuleCurriculum; lesson: Lesson; index: number; next: Lesson | null; previous: Lesson | null } | null {
  const module = curriculumFor(moduleSlug);
  if (!module) return null;

  const index = module.lessons.findIndex((lesson) => lesson.slug === lessonSlug);
  if (index < 0) return null;

  return {
    module,
    lesson: module.lessons[index]!,
    index,
    next: module.lessons[index + 1] ?? null,
    previous: module.lessons[index - 1] ?? null,
  };
}

/** Total authored minutes for a module. */
export function moduleMinutes(slug: string): number {
  const module = curriculumFor(slug);
  if (!module) return 0;
  return module.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);
}

/** Lesson slugs in order, for progress calculations. */
export function lessonKeys(slug: string): string[] {
  const module = curriculumFor(slug);
  if (!module) return [];
  return module.lessons.map((lesson) => lesson.slug);
}

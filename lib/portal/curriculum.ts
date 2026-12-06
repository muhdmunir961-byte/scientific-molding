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
  videos: Record<string, string>;
}

const FILE = lessonsRaw as LessonsFile;
const VIDEOS = (videosRaw as VideosFile).videos ?? {};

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
      videoId: VIDEOS[`${slug}/${lesson.slug}`] ?? lesson.videoId ?? '',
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

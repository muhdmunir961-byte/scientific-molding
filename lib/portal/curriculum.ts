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
import { studyFor, type Study } from './m1-studies';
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
  /**
   * Which block of the module this lesson belongs to.
   *
   * Set explicitly when a lesson is not about a workbook study — the sign-off
   * lesson has no study record, and without this it would fall into the
   * foundation block by default and read as an introduction.
   */
  group?: 'foundation' | 'validation' | 'development' | 'signoff';
  /**
   * The workbook studies this lesson is about, resolved from
   * `studySlugs` in the authored JSON.
   *
   * The prose explains the judgement; the study record carries the purpose,
   * the target, the procedure and the formula. Keeping them apart and joining
   * them here means a lesson cannot describe a procedure that differs from the
   * one the reference table shows.
   */
  studies: Study[];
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
      /*
       * `studySlugs` is authored as an array so a lesson can cover more than one
       * workbook tab — the deflection lesson covers the platen and the mould.
       * Unknown slugs are dropped rather than rendered as an empty panel: a
       * renamed study should make its panel disappear, not appear blank.
       */
      studies: ((lesson as { studySlugs?: string[] }).studySlugs ?? [])
        .map((entry) => studyFor(entry))
        .filter((entry): entry is Study => entry !== null),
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

/**
 * What a lesson actually offers, so the list can say so before the click.
 *
 * ── Why this exists ─────────────────────────────────────────────────────
 * The portal has two kinds of lesson and nothing on screen said which was
 * which. A member opened a Module 1 practical and found five tabs — a gated
 * procedure, a simulator, a printable jobsheet — then opened a Module 2 lesson
 * and found two. Both sat in the same list with the same arrow, so the
 * difference read as something broken rather than as a difference in material.
 *
 * The label is derived from the lesson's own record, never stored, so it cannot
 * drift: a lesson gains or loses the label the moment its study or its video is
 * added.
 */
export type LessonKind = 'lab' | 'reading' | 'video';

export interface LessonOffer {
  readonly kind: LessonKind;
  /** `Lab · SOP, simulator, jobsheet` or `Reading` — for the row's second line. */
  readonly detail: string;
  /** True when the lesson has a study, which is what the five tabs need. */
  readonly hasLab: boolean;
}

export function lessonOffer(lesson: Lesson): LessonOffer {
  if (lesson.studies.length > 0) {
    return {
      kind: 'lab',
      detail: 'Lab · SOP, simulator, jobsheet',
      hasLab: true,
    };
  }

  return {
    kind: lesson.videoId ? 'video' : 'reading',
    detail: lesson.videoId ? 'Reading · video' : 'Reading',
    hasLab: false,
  };
}

/** How many lessons in a module carry a lab. Used for the module's own label. */
export function moduleLabCount(slug: string): number {
  const module = curriculumFor(slug);
  if (!module) return 0;
  return module.lessons.filter((lesson) => lesson.studies.length > 0).length;
}

/**
 * The stage gate.
 *
 * ── Why the order is enforced and not only shown ────────────────────────
 * The workbook is a dependency chain, not a syllabus: every study after the
 * check ring measures something by weighing a short shot, so a member who runs
 * the melt temperature study on a machine with a leaking ring records a number
 * that is wrong and cannot tell. The lesson list showed the order; nothing
 * stopped a member opening lesson 17 first.
 *
 * ── What is gated ───────────────────────────────────────────────────────
 * Blocks, not lessons. Inside "machine validation" the five studies are
 * independent enough that forcing 5 → 6 → 7 would be a tax with no teaching in
 * it, and a member who has already done the pressure response on their own
 * machine should not have to walk through the earlier ones to record it. The
 * block opens when the previous block is finished.
 *
 * ── What is not gated ───────────────────────────────────────────────────
 * `owner` and `trainer` are never locked. A trainer has to be able to open any
 * lesson to answer a question about it, and the owner has to be able to check
 * what a member sees.
 */
export type Stage = 'foundation' | 'validation' | 'development' | 'signoff';

export const STAGE_ORDER: readonly Stage[] = ['foundation', 'validation', 'development', 'signoff'];

export const STAGE_TITLE: Record<Stage, string> = {
  foundation: 'How this course thinks',
  validation: 'Machine validation — can the machine be trusted?',
  development: 'Process development — what is the process?',
  signoff: 'The sign-off — is the process finished?',
};

export const STAGE_BLURB: Record<Stage, string> = {
  foundation: 'read first',
  validation: 'six studies, in dependency order',
  development: 'nine studies, each producing a process sheet value',
  signoff: 'twenty points',
};

/**
 * The block's name as it reads inside a sentence.
 *
 * `STAGE_TITLE` is a heading — "How this course thinks" — and pasting it into
 * "opens when … is finished" produced "opens when how this course thinks is
 * finished", which is not English. These are the same blocks as noun phrases.
 */
export const STAGE_NAME: Record<Stage, string> = {
  foundation: 'the four foundation lessons',
  validation: 'the machine validation block',
  development: 'the process development block',
  signoff: 'the sign-off',
};

/**
 * The verb that agrees with the name above.
 *
 * "the four foundation lessons is finished" is wrong; "the machine validation
 * block is finished" is right. A plural noun needs a plural verb, and this is
 * the one place where the block names differ in number.
 */
export const STAGE_VERB: Record<Stage, string> = {
  foundation: 'are',
  validation: 'is',
  development: 'is',
  signoff: 'is',
};

/** The stage a lesson belongs to, from its own record. */
export function stageOfLesson(lesson: Lesson): Stage {
  return lesson.group ?? (lesson.studies[0]?.group as Stage | undefined) ?? 'foundation';
}

export interface LessonAccess {
  readonly lesson: Lesson;
  readonly index: number;
  readonly stage: Stage;
  /** False when an earlier block is not finished. */
  readonly open: boolean;
  /** The block that has to be finished first, when this one is locked. */
  readonly blockedBy: Stage | null;
}

/**
 * Which lessons a member may open, given the ones they have finished.
 *
 * A block is open when every lesson in every earlier block is complete. That
 * rule needs no stored state: finishing a lesson writes a progress row, and the
 * lock is recomputed from those rows on every render, so a member who is given
 * credit for a block is unlocked immediately and nothing can go stale.
 */
export function lessonAccess(
  slug: string,
  completed: ReadonlySet<string>,
  options: { exempt?: boolean } = {},
): LessonAccess[] {
  const module = curriculumFor(slug);
  if (!module) return [];

  const rows = module.lessons.map((lesson, index) => ({
    lesson,
    index,
    stage: stageOfLesson(lesson),
  }));

  /* The first block that still has an unfinished lesson. Everything after it is
     locked; everything at or before it is open. */
  let firstUnfinished: Stage | null = null;
  for (const stage of STAGE_ORDER) {
    const inStage = rows.filter((row) => row.stage === stage);
    if (inStage.length === 0) continue;
    const allDone = inStage.every((row) => completed.has(`${slug}/${row.lesson.slug}`));
    if (!allDone) {
      firstUnfinished = stage;
      break;
    }
  }

  const limit = options.exempt
    ? STAGE_ORDER.length
    : firstUnfinished
      ? STAGE_ORDER.indexOf(firstUnfinished)
      : STAGE_ORDER.length;

  return rows.map((row) => {
    const position = STAGE_ORDER.indexOf(row.stage);
    const open = options.exempt || position <= limit;
    return {
      ...row,
      open,
      blockedBy: open ? null : (firstUnfinished ?? null),
    };
  });
}

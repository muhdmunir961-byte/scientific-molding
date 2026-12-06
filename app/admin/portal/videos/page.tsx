import { requirePage } from '@/lib/admin/page-guard';
import { curriculumFor } from '@/lib/portal/curriculum';
import { PORTAL_MODULES } from '@/lib/portal/modules';

import VideoManager from './VideoManager';

export const dynamic = 'force-dynamic';

/**
 * Lesson videos.
 *
 * The lesson list is built on the server from the curriculum so the manager can
 * never drift from the actual course — a lesson added to `lessons.json` appears
 * here without a second registration step.
 */
export default async function PortalVideosPage() {
  await requirePage();

  const lessons = PORTAL_MODULES.flatMap((module) => {
    const curriculum = curriculumFor(module.slug);
    if (!curriculum) return [];

    return curriculum.lessons.map((lesson) => ({
      key: `${module.slug}/${lesson.slug}`,
      moduleSlug: module.slug,
      moduleTitle: module.title,
      lessonSlug: lesson.slug,
      lessonTitle: lesson.title,
      minutes: lesson.minutes,
    }));
  });

  return (
    <>
      <h1 className="admin-title">Lesson videos</h1>
      <p className="admin-lede">
        Attach a YouTube link to any lesson. The video plays inside the lesson page,
        next to the written content. Saving commits the change and redeploys the site.
      </p>

      <VideoManager lessons={lessons} />
    </>
  );
}

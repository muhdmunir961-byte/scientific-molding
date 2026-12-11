import Link from 'next/link';
import { notFound } from 'next/navigation';

import { findLesson } from '@/lib/portal/curriculum';
import { EMPTY_VIDEO, embedUrl, SHAPE_RATIO } from '@/lib/portal/video-frame';
import { currentAccess } from '@/lib/portal/guard';
import { completedLessonKeys } from '@/lib/portal/progress';

import LessonActions from './LessonActions';

export const dynamic = 'force-dynamic';

/**
 * One lesson.
 *
 * ── Layout reasoning ────────────────────────────────────────────────────
 * Reading width is capped at 68ch because a lesson is prose, not a dashboard.
 * The lesson list sits in a sidebar on wide screens so a member can see where
 * they are in the module without going back; on a phone it collapses to a
 * "back to module" link, which is the only navigation that matters there.
 *
 * ── Why the video is embedded rather than linked ────────────────────────
 * The brief was explicit: watch it here. A `youtube-nocookie` embed keeps the
 * lesson in context and avoids the tracking cookie until play.
 */
export default async function LessonPage({
  params,
}: {
  params: Promise<{ slug: string; lesson: string }>;
}) {
  const { slug, lesson: lessonSlug } = await params;
  const access = await currentAccess();
  if (!access) return null;

  const found = findLesson(slug, lessonSlug);
  if (!found) notFound();

  const { module, lesson, index, next, previous } = found;
  const done = await completedLessonKeys(access.user.id);
  const isDone = done.has(`${slug}/${lesson.slug}`);

  return (
    <>
      <Link className="portal-back" href={`/portal/modules/${slug}`}>
        ← {module.slug.split('-')[0]?.toUpperCase()} · module overview
      </Link>

      <div className="lesson-shell">
        <article className="lesson-main">
          <p className="portal-eyebrow">
            Lesson {index + 1} of {module.lessons.length} · {lesson.minutes} min · {lesson.type}
          </p>
          <h1 className="lesson-title">{lesson.title}</h1>
          <p className="lesson-summary">{lesson.summary}</p>

          {lesson.videoId ? (
            /*
             * The frame is the trainer's crop, not a fixed 16:9.
             *
             * A 4:3 screen recording letterboxed inside a 16:9 player and a
             * vertical phone clip pillarboxed in it both read as "small" beside
             * a lesson that fills its frame. `shape` sets the box, and
             * `focusX/focusY` decide which part of the picture survives when the
             * box is narrower than the video — which is the crop. YouTube cannot
             * crop an embed, so this is the only way to make a mixed course look
             * like one course.
             *
             * `start`/`end` go to YouTube rather than being trimmed locally, so
             * the scrubber still shows the real video and a member can rewind
             * past the trim.
             */
            <div
              className="lesson-video"
              data-shape={lesson.video?.shape ?? '16:9'}
              style={{
                aspectRatio: `${SHAPE_RATIO[lesson.video?.shape ?? '16:9']}`,
                ['--video-focus-x' as string]: `${lesson.video?.focusX ?? 50}%`,
                ['--video-focus-y' as string]: `${lesson.video?.focusY ?? 50}%`,
              }}
            >
              {/*
                * The box is the crop; the iframe fills it exactly.
                *
                * No `object-fit` on an iframe: it is non-standard for replaced
                * sub-documents and, where it does apply, it scales the whole
                * player — the letterbox included — which distorts the video.
                * What makes the frame honest is the SHAPE matching the source,
                * and that is what the trainer picks in the panel. `focusX/Y` are
                * carried as custom properties because the thumbnail preview in
                * the panel uses them; a playing video is already centred by
                * YouTube.
                */}
              <iframe
                src={embedUrl(lesson.video ?? { ...EMPTY_VIDEO, id: lesson.videoId })}
                title={lesson.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
              />
            </div>
          ) : (
            <div className="lesson-video lesson-video-empty">
              <div>
                <strong>Video for this lesson is not attached yet</strong>
                <span>
                  The trainer adds it from the admin panel. The written lesson below
                  covers the same ground.
                </span>
              </div>
            </div>
          )}

          {/*
            * The study, rendered from the typed record rather than restated in
            * prose.
            *
            * A lesson about a workbook study has five things the reader needs
            * and must be able to trust: what it is for, the pass criterion, what
            * it produces, the procedure, and the arithmetic. Written twice — once
            * as a paragraph and once as a table — they drift, and the drift is
            * invisible until somebody runs the test from the wrong version.
            *
            * Here the prose says why the study matters and how to read it; this
            * panel says exactly what to do. One source, so they cannot disagree.
            */}
          {lesson.studies.map((study) => (
            <section className="study-panel" key={study.slug} aria-label={`Workbook study: ${study.title}`}>
              <header className="study-head">
                <div>
                  <p className="study-kicker">Workbook study</p>
                  <h2>{study.title}</h2>
                </div>
                <span className="study-tab" title="Tab name in the workbook">
                  {study.tab}
                </span>
              </header>

              <div className="study-target" data-judged={study.target.includes('Recorded') ? 'reading' : 'pass'}>
                <span className="study-target-label">
                  {study.target.includes('Recorded') ? 'Recorded reading' : 'Pass criterion'}
                </span>
                <strong>{study.target}</strong>
                {study.targetNote && <p>{study.targetNote}</p>}
              </div>

              <div className="study-purpose">
                <span>Purpose</span>
                <p>{study.purpose}</p>
              </div>

              <div className="study-two">
                <div>
                  <span className="study-label">What it produces</span>
                  <p>{study.produces}</p>
                </div>
                <div>
                  <span className="study-label">Before it means anything</span>
                  <p>{study.prerequisite}</p>
                </div>
              </div>

              <div className="study-steps">
                <span className="study-label">Procedure</span>
                <ol>
                  {study.steps.map((step) => (
                    <li key={step.slice(0, 40)}>{step}</li>
                  ))}
                </ol>
              </div>

              {study.formula && (
                <div className="study-formula">
                  <span className="study-label">The arithmetic</span>
                  <p>{study.formula}</p>
                </div>
              )}

              <div className="study-decision">
                <span className="study-label">What the result decides</span>
                <p>{study.decision}</p>
              </div>

              <div className="study-equipment">
                <span className="study-label">Equipment</span>
                <ul>
                  {study.equipment.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </section>
          ))}

          <div className="lesson-body">
            {lesson.sections.map((section) => (
              <section key={section.heading}>
                <h2>{section.heading}</h2>
                {section.body.split('\n\n').map((paragraph) => (
                  <p key={paragraph.slice(0, 40)}>{paragraph}</p>
                ))}
              </section>
            ))}

            <section className="lesson-keys">
              <h2>What to remember</h2>
              <ul>
                {lesson.keyPoints.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </section>

            {lesson.slug === 'clamp-force-study' && (
              <p className="study-tool-link">
                <Link href="/portal/tools/clamp-force">
                  Open the clamp force calculator →
                </Link>
                <span>
                  The two methods, the press ladder and a printable result sheet.
                  The model is a cell-by-cell port of the trainer&rsquo;s workbook.
                </span>
              </p>
            )}

            <section className="lesson-task">
              <p className="portal-eyebrow" style={{ margin: 0 }}>Practice task</p>
              <h2>{lesson.task.title}</h2>
              <p>{lesson.task.detail}</p>
              <p className="portal-small portal-muted" style={{ margin: 0 }}>
                Submit it from the module page when you have done it — the trainer
                reviews submissions there.
              </p>
            </section>
          </div>

          <LessonActions
            moduleSlug={slug}
            lessonSlug={lesson.slug}
            alreadyDone={isDone}
            nextHref={next ? `/portal/modules/${slug}/lessons/${next.slug}` : `/portal/modules/${slug}`}
            previousHref={previous ? `/portal/modules/${slug}/lessons/${previous.slug}` : null}
          />
        </article>

        <aside className="lesson-side" aria-label="Lessons in this module">
          <p className="lesson-side-title">{module.slug.split('-')[0]?.toUpperCase()} lessons</p>
          <ol className="lesson-side-list">
            {module.lessons.map((entry, entryIndex) => {
              const entryDone = done.has(`${slug}/${entry.slug}`);
              return (
                <li key={entry.slug}>
                  <Link
                    href={`/portal/modules/${slug}/lessons/${entry.slug}`}
                    aria-current={entry.slug === lesson.slug ? 'page' : undefined}
                    data-done={entryDone}
                  >
                    <span className="lesson-side-mark" aria-hidden="true">
                      {entryDone ? '✓' : entryIndex + 1}
                    </span>
                    <span>{entry.title}</span>
                    <small>{entry.minutes}m</small>
                  </Link>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>
    </>
  );
}

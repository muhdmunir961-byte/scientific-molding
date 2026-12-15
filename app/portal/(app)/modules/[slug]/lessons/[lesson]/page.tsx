import Link from 'next/link';
import { notFound } from 'next/navigation';

import { listQuizzes } from '@/lib/portal/content';
import { findLesson, lessonAccess, STAGE_NAME, STAGE_VERB } from '@/lib/portal/curriculum';
import { findPortalModule } from '@/lib/portal/modules';
import {
  CHECK_SHEET,
  CHECK_SHEET_TOTAL,
  COOLING_TARGETS,
  COOLING_TARGET_UNIT,
  rpmFor,
  SCREW_DIAMETERS,
  SCREW_SPEED_WARNING,
  SCREW_SPEEDS,
} from '@/lib/portal/m1-studies';
import { EMPTY_VIDEO, embedUrl, SHAPE_RATIO } from '@/lib/portal/video-frame';
import { currentAccess } from '@/lib/portal/guard';
import { completedLessonKeys, confirmedSopSteps } from '@/lib/portal/progress';

import LessonActions from './LessonActions';
import LessonLab from './LessonLab';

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

  /*
   * The gate, enforced here as well as on the list.
   *
   * Hiding the link is not locking the lesson: the URL is guessable, it is in
   * the member's history from before the gate existed, and a trainer may have
   * pasted it. A locked lesson shows what it is and what has to be finished
   * first, rather than a 404 that reads as a broken portal.
   */
  const exemptRole =
    access.user.role === 'trainer' || access.user.role === 'owner' || access.user.role === 'admin';
  const thisRow = lessonAccess(slug, done, { exempt: exemptRole }).find(
    (row) => row.lesson.slug === lesson.slug,
  );
  /*
   * The sign-off lesson is the exception.
   *
   * It is gated like everything else, but what it contains — the twenty-point
   * check sheet — is the list of what a finished process has to prove. A member
   * should be able to read the standard they are being marked against from day
   * one: hiding the marking scheme is not a teaching method. The lesson still
   * cannot be marked complete until the blocks before it are finished.
   */
  if (thisRow && !thisRow.open && lesson.slug !== 'process-sign-off') {
    return (
      <>
        <p className="portal-eyebrow">
          {module.slug.split('-')[0]?.toUpperCase()} · locked
        </p>
        <h1 className="portal-title">{lesson.title}</h1>
        <div className="portal-card">
          <p style={{ marginTop: 0 }}>
            This lesson opens once{' '}
            <strong>{STAGE_NAME[thisRow.blockedBy ?? 'foundation']}</strong>{' '}
            {STAGE_VERB[thisRow.blockedBy ?? 'foundation']} finished.
          </p>
          <p className="portal-small portal-muted">
            The studies are a dependency chain: a reading taken before the block it depends on
            is a number you cannot trust. Finish the block and this one opens by itself.
          </p>
          <p style={{ marginBottom: 0 }}>
            <Link className="portal-button" href={`/portal/modules/${slug}`}>
              Back to {module.slug.split('-')[0]?.toUpperCase()}&rsquo;s lessons →
            </Link>
          </p>
        </div>
      </>
    );
  }

  /* The module's own knowledge check, so the exercises tab links to the right one. */
  const quizzes = await listQuizzes();
  const quiz = quizzes.find((entry) => entry.module_slug === slug) ?? null;

  /* Which procedure steps this member has already confirmed, for the meter. */
  const sopSteps = await confirmedSopSteps(access.user.id, `${slug}/${lesson.slug}`);

  /*
   * The lab code shown in the bar.
   *
   * Short enough to read at a glance on a phone and derived from the curriculum:
   * M1·T01 for a practical task, M1·L01 for a reading. A trainer can call one
   * out on the floor and it resolves to one workspace.
   */
  const moduleCode = module.slug.split('-')[0]?.toUpperCase() ?? 'M1';
  const moduleTitle = findPortalModule(slug)?.title ?? moduleCode;
  const taskLessons = module.lessons.filter((entry) => entry.studies.length > 0);
  const taskIndex = taskLessons.findIndex((entry) => entry.slug === lesson.slug) + 1;
  const isTask = lesson.studies.length > 0;
  const labCode = isTask
    ? `${moduleCode}·T${String(taskIndex).padStart(2, '0')}`
    : `${moduleCode}·L${String(index + 1).padStart(2, '0')}`;

  return (
    <>
      <div className="vlab">
        <article className="lesson-main">
          {/*
            * The lab: basics, the gated procedure, the simulator, the exercises
            * and the printable jobsheet, as five tabs of one route.
            *
            * They are one route and not five pages because they are one
            * practical: the member reads, then runs the procedure at the machine,
            * then types the readings, then prints the record. Splitting them
            * across routes would lose which study the member was in the middle
            * of, which is exactly what a close-the-tab-on-the-shop-floor needs
            * to survive.
            */}
          <LessonLab
            lesson={lesson}
            moduleSlug={slug}
            moduleCode={moduleCode}
            moduleTitle={moduleTitle}
            labCode={labCode}
            position={
              isTask
                ? { index: taskIndex, total: taskLessons.length, label: 'Task' }
                : { index: index + 1, total: module.lessons.length, label: 'Lesson' }
            }
            backHref={`/portal/modules/${slug}`}
            quizHref={quiz ? `/portal/quiz/${quiz.slug}` : null}
            confirmedSteps={sopSteps}
            video={
              lesson.videoId ? (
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
              )
            }
          >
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

                <div className="study-purpose">
                  <span>Purpose</span>
                  <p>{study.purpose}</p>
                </div>

                {/* The numbered procedure is not repeated here: it is run in the
                    SOP rail directly above this card, and printing it twice made
                    the page look like it had lost its place. */}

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

              </section>
            ))}

            {lesson.slug === 'process-sign-off' && (
              <section className="check-sheet" aria-label="DECOUPLED MOLDING II process development check sheet">
                <header className="check-head">
                  <div>
                    <p className="study-kicker">DECOUPLED MOLDING&reg; II &middot; Master Molder I</p>
                    <h2>Process Development Check Sheet</h2>
                  </div>
                  <div className="check-total">
                    <strong>{CHECK_SHEET_TOTAL}</strong>
                    <span>points</span>
                  </div>
                </header>

                {CHECK_SHEET.map((section) => (
                  <div className="check-section" key={section.title}>
                    <div className="check-section-head">
                      <h3>{section.title}</h3>
                      <span>
                        {section.items.reduce((sum, item) => sum + item.points, 0)} points
                      </span>
                    </div>
                    <p className="check-note">{section.note}</p>

                    <ul className="check-list">
                      {section.items.map((item) => (
                        <li key={item.criterion}>
                          <span className="check-points">{item.points}</span>
                          <div className="check-body">
                            <strong>{item.criterion}</strong>
                            <p>{item.requirement}</p>
                            <span className="check-evidence">Evidence: {item.evidence}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            )}

            {lesson.slug === 'screw-speed-recovery-cushion' && (
              <section className="ref-table-block" aria-label="Screw surface speed reference">
                <div className="ref-head">
                  <h2>Screw surface speed by material</h2>
                  <span>mm/s &middot; the tab&rsquo;s RPM columns are derived from the optimum</span>
                </div>

                <p className="ref-warning">{SCREW_SPEED_WARNING}</p>

                <div className="ref-scroll">
                  <table className="ref-table">
                    <thead>
                      <tr>
                        <th scope="col">Material</th>
                        <th scope="col">Drying</th>
                        <th scope="col" className="num">Lower</th>
                        <th scope="col" className="num">Optimum</th>
                        <th scope="col" className="num">Maximum</th>
                        <th scope="col" className="num">RPM @ 30 mm</th>
                      </tr>
                    </thead>
                    <tbody>
                      {SCREW_SPEEDS.map((row) => (
                        <tr key={row.material}>
                          <th scope="row">{row.material}</th>
                          <td>{row.drying}</td>
                          <td className="num">{row.lower}</td>
                          <td className="num">{row.optimum}</td>
                          <td className="num">{row.maximum}</td>
                          <td className="num">{Math.round(rpmFor(row.optimum, 30))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className="ref-foot">
                  RPM shown for a 30 mm screw, computed with{' '}
                  <code>RPM = surface speed &divide; (0.0524 &times; diameter)</code>. The workbook
                  carries columns for {SCREW_DIAMETERS.join(', ')} mm; the formula above replaces
                  the need to look them up.
                </p>
              </section>
            )}

            {lesson.slug === 'cooling-optimisation' && (
              <section className="ref-table-block" aria-label="Part temperature at ejection targets">
                <div className="ref-head">
                  <h2>Part temperature at ejection by material</h2>
                  <span>three tolerance bands, as the workbook tab prints them</span>
                </div>

                <p className="ref-warning" data-tone="warn">
                  <strong>Check the unit.</strong> {COOLING_TARGET_UNIT.note}
                </p>

                <div className="ref-scroll">
                  <table className="ref-table">
                    <thead>
                      <tr>
                        <th scope="col" rowSpan={2}>Material</th>
                        <th scope="col" colSpan={2}>High tolerance</th>
                        <th scope="col" colSpan={2}>Medium</th>
                        <th scope="col" colSpan={2}>Low tolerance</th>
                      </tr>
                      <tr>
                        <th scope="col" className="num">min</th>
                        <th scope="col" className="num">max</th>
                        <th scope="col" className="num">min</th>
                        <th scope="col" className="num">max</th>
                        <th scope="col" className="num">min</th>
                        <th scope="col" className="num">max</th>
                      </tr>
                    </thead>
                    <tbody>
                      {COOLING_TARGETS.map((row) => (
                        <tr key={row.material}>
                          <th scope="row">{row.material}</th>
                          <td className="num">{row.high[0]}</td>
                          <td className="num">{row.high[1]}</td>
                          <td className="num">{row.medium[0]}</td>
                          <td className="num">{row.medium[1]}</td>
                          <td className="num">{row.low[0]}</td>
                          <td className="num">{row.low[1]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className="ref-foot">
                  Values transcribed from the Cooling Optimization tab. The sheet labels them{' '}
                  {COOLING_TARGET_UNIT.asPrinted}; read the warning above before using any of them
                  on a process sheet.
                </p>
              </section>
            )}
          </LessonLab>

          {thisRow && !thisRow.open && (
            <div className="portal-notice" data-tone="info" style={{ marginBottom: 18 }}>
              <strong>This is a reference copy.</strong> The check sheet is readable now so you
              know what a finished process has to prove. You can mark it complete once{' '}
              {STAGE_NAME[thisRow.blockedBy ?? 'foundation']}{' '}
              {STAGE_VERB[thisRow.blockedBy ?? 'foundation']} finished.
            </div>
          )}

          {(!thisRow || thisRow.open) && (
          <LessonActions
            moduleSlug={slug}
            lessonSlug={lesson.slug}
            itemLabel={isTask ? 'task' : 'lesson'}
            alreadyDone={isDone}
            nextHref={next ? `/portal/modules/${slug}/lessons/${next.slug}` : `/portal/modules/${slug}`}
            previousHref={previous ? `/portal/modules/${slug}/lessons/${previous.slug}` : null}
          />
          )}
        </article>

        <aside className="lesson-side vlab-lessons" aria-label="Lessons in this module">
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

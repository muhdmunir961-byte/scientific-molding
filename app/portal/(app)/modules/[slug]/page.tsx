import Link from 'next/link';
import { notFound } from 'next/navigation';

import {
  bestAttempt,
  listAttempts,
  listDocuments,
  listPostsForModule,
  listQuizzes,
  listSubmissionsForUser,
} from '@/lib/portal/content';
import { formatDay, formatDateTime, fileLabel } from '@/lib/portal/format';
import { currentAccess } from '@/lib/portal/guard';
import { findPortalModule } from '@/lib/portal/modules';
import { completedLessonKeys, moduleProgress, viewedDocumentIds } from '@/lib/portal/progress';
import {
  curriculumFor,
  lessonAccess,
  lessonOffer,
  STAGE_BLURB,
  STAGE_NAME,
  STAGE_ORDER,
  STAGE_VERB,
  STAGE_TITLE,
} from '@/lib/portal/curriculum';

import SubmissionForm from './SubmissionForm';

export const dynamic = 'force-dynamic';

/**
 * One module: what it is for, what is in it, and what the member owes.
 *
 * Documents are grouped by kind rather than listed flat, because "scope" and
 * "job sheet" are used at different moments in a course and a mixed list makes
 * the member read every title to find the right one.
 */
function M1StartMenu({
  slug,
  rows,
  done,
  taskNumber,
}: {
  slug: string;
  rows: ReturnType<typeof lessonAccess>;
  done: ReadonlySet<string>;
  taskNumber: Map<string, number>;
}) {
  const foundation = rows.filter((row) => row.stage === 'foundation');
  const validation = rows.filter((row) => row.stage === 'validation');
  const development = rows.filter((row) => row.stage === 'development');

  const item = (row: (typeof rows)[number], label?: string) => {
    const task = taskNumber.get(row.lesson.slug);
    const complete = done.has(`${slug}/${row.lesson.slug}`);
    const title = label ?? (task ? `Task ${String(task).padStart(2, '0')} · ${row.lesson.title}` : row.lesson.title);
    const content = (
      <>
        <span className="m1-start-check" aria-hidden="true">{complete ? '✓' : row.open ? '' : '🔒'}</span>
        <span className="m1-start-label">{title}</span>
        <span className="m1-start-state">{complete ? 'Done' : row.open ? 'Open →' : 'Locked'}</span>
      </>
    );
    if (!row.open) return <div className="m1-start-item is-locked" key={row.lesson.slug}>{content}</div>;
    return <Link className="m1-start-item" href={`/portal/modules/${slug}/lessons/${row.lesson.slug}`} key={row.lesson.slug}>{content}</Link>;
  };

  const reference = (label: string, detail: string, href?: string) => {
    const content = <><span className="m1-start-check" aria-hidden="true">□</span><span className="m1-start-label"><strong>{label}</strong><small>{detail}</small></span><span className="m1-start-state">{href ? 'Open →' : 'Reference'}</span></>;
    return href
      ? <Link className="m1-start-item is-reference" href={href} key={label}>{content}</Link>
      : <div className="m1-start-item is-reference is-note" key={label}>{content}</div>;
  };

  return (
    <section className="m1-start-menu" aria-labelledby="m1-start-menu-title">
      <div className="m1-start-head">
        <div>
          <p className="portal-eyebrow">Module 1 · Workbook path</p>
          <h2 id="m1-start-menu-title">Start Menu</h2>
          <p>Choose a study from the same two columns as the workbook. One task opens one workspace; its reference, evidence and jobsheet stay together.</p>
        </div>
        <span className="m1-start-note">1 task = 1 workspace</span>
      </div>
      {foundation.length > 0 && (
        <section className="m1-start-foundation" aria-labelledby="m1-foundation-title">
          <h3 id="m1-foundation-title">Foundation reading</h3>
          <p>Read these before running the practical studies.</p>
          <div>{foundation.map((row) => item(row))}</div>
        </section>
      )}
      <div className="m1-start-columns">
        <section className="m1-start-column m1-start-validation" aria-labelledby="m1-validation-title">
          <h3 id="m1-validation-title">Machine Validation</h3>
          <p>Can the machine be trusted?</p>
          <div>{validation.map((row) => item(row))}</div>
        </section>
        <section className="m1-start-column m1-start-development" aria-labelledby="m1-development-title">
          <h3 id="m1-development-title">Process Development</h3>
          <p>What process should go on the sheet?</p>
          <div>{development.map((row) => item(row))}</div>
        </section>
      </div>
      <section className="m1-start-references" aria-labelledby="m1-reference-title">
        <h3 id="m1-reference-title">Reference sheets</h3>
        <div>
          {reference('DECOUPLED MOLDING® II Process Sheet', 'D2 · twenty-point sign-off sheet', `/portal/modules/${slug}/lessons/process-sign-off`)}
          {reference('DECOUPLED MOLDING® III Process Sheet', 'D3 · reference described in the sign-off lesson', `/portal/modules/${slug}/lessons/process-sign-off#d3`)}
          {reference('Return on Investment (ROI) Form', 'Workbook reference · not digitized in the portal yet')}
        </div>
      </section>
    </section>
  );
}

export default async function ModulePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const module = findPortalModule(slug);
  if (!module) notFound();

  const access = await currentAccess();
  if (!access) return null;

  const [documents, quizzes, submissions, threads] = await Promise.all([
    listDocuments({ moduleSlug: slug }),
    listQuizzes(),
    listSubmissionsForUser(access.user.id),
    listPostsForModule(slug, 5),
  ]);

  const quiz = quizzes.find((entry) => entry.module_slug === slug);
  const attempt = quiz ? await bestAttempt(access.user.id, quiz.id) : null;
  const moduleSubmissions = submissions.filter((entry) => entry.module_slug === slug);

  const attempts = await listAttempts(access.user.id);
  const progress = await moduleProgress(access.user.id, attempts);
  const state = progress.find((entry) => entry.slug === slug);
  const viewed = await viewedDocumentIds(access.user.id);
  const completedDocs = documents.filter((doc) => viewed.has(doc.id));

  const curriculum = curriculumFor(slug);
  const lessonDone = await completedLessonKeys(access.user.id);
  /* A workbook study is one practical task. Number tasks independently from
     the four foundation readings so the module page matches the owner's task
     list: one task opens one dedicated workspace and one jobsheet. */
  const taskLessons = curriculum?.lessons.filter((lesson) => lesson.studies.length > 0) ?? [];
  const taskNumber = new Map(taskLessons.map((lesson, index) => [lesson.slug, index + 1]));
  const tasksDone = taskLessons.filter((lesson) => lessonDone.has(`${slug}/${lesson.slug}`)).length;

  const groups = ['material', 'scope', 'sop', 'jobsheet', 'format'] as const;

  /*
   * Three blocks, in the order the course has to be worked through.
   *
   * A lesson with no study is foundation reading; a lesson with a study belongs
   * to that study's group on the workbook's own START tab (machine validation
   * or process development). Ordering by first appearance rather than by a
   * hard-coded list means reordering the curriculum reorders the page, which is
   * what an author expects.
   */
  /*
   * The gate.
   *
   * Trainers and the owner see everything: a trainer has to open a lesson to
   * answer a question about it. A member sees the blocks up to the first one
   * they have not finished.
   */
  const exempt =
    access.user.role === 'trainer' || access.user.role === 'owner' || access.user.role === 'admin';
  const accessRows = lessonAccess(slug, lessonDone, { exempt });
  const lessonGroups = STAGE_ORDER.filter((stage) => accessRows.some((row) => row.stage === stage)).map(
    (stage) => ({
      id: stage,
      title: STAGE_TITLE[stage],
      blurb: STAGE_BLURB[stage],
      lessons: accessRows.filter((row) => row.stage === stage),
    }),
  );

  return (
    <>
      <Link className="portal-back" href="/portal/modules">
        ← All modules
      </Link>

      <p className="portal-eyebrow">
        {module.level} · {module.days} days
      </p>
      <h1 className="portal-title">{module.title}</h1>
      <p className="portal-lead">{module.summary}</p>

      <div className="portal-progress" style={{ maxWidth: 460, marginBottom: 26 }}>
        <div className="portal-progress-label">
          <span>
            {state?.status === 'completed'
              ? 'Module complete'
              : state?.status === 'in_progress'
                ? 'In progress'
                : 'Not started'}{' '}
            · {state?.lessonsDone ?? 0} of {state?.lessonsTotal ?? 0} lessons
          </span>
          <strong>{state?.percent ?? 0}%</strong>
        </div>
        <div className="portal-progress-track" role="progressbar" aria-valuenow={state?.percent ?? 0} aria-valuemin={0} aria-valuemax={100}>
          <div className="portal-progress-fill" style={{ width: `${Math.max(2, state?.percent ?? 0)}%` }} />
        </div>

        {/*
          The three things the percentage is made of.

          A member read "0 of 20 lessons" beside "2%" and could not reconcile
          them: a document had been opened, and documents count. The weights are
          a deliberate decision — lessons are the course, documents and the quiz
          are additional evidence — so the answer is to show the sum, not to
          flatten the weights until the arithmetic stops surprising anyone.
        */}
        <p className="portal-progress-sum">
          Lessons ×2 · {state?.lessonsDone ?? 0}/{state?.lessonsTotal ?? 0}
          {' — '}documents ×1 · {state?.docsViewed ?? 0}/{state?.docsTotal ?? 0}
          {' — '}quiz ×1 · {state?.quizPassed ? 'passed' : 'pending'}
        </p>
      </div>

      <div className="portal-grid portal-grid-2">
        <section className="portal-card">
          <h2 style={{ fontFamily: 'var(--font-poppins)', fontSize: 15, margin: '0 0 12px' }}>
            What you will be able to do
          </h2>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8 }}>
            {module.outcomes.map((outcome) => (
              <li key={outcome} className="portal-small" style={{ lineHeight: 1.55 }}>
                {outcome}
              </li>
            ))}
          </ul>
        </section>

        <section className="portal-card">
          <h2 style={{ fontFamily: 'var(--font-poppins)', fontSize: 15, margin: '0 0 12px' }}>
            Topics covered
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {module.topics.map((topic) => (
              <span key={topic} className="portal-badge">{topic}</span>
            ))}
          </div>
        </section>
      </div>

      {/*
        * Lessons first, resources second.
        *
        * The order used to be "syllabus → resources → lessons", with the
        * lessons buried inside a section headed by the module's paperwork. On a
        * course whose weighting is lessons 2× documents, the thing a member
        * does every session was the last thing on the page. Lessons are now
        * their own section directly under the progress bar, and the paperwork
        * follows it.
        */}
      {slug === 'm1-fundamental' && curriculum && (
        <M1StartMenu
          slug={slug}
          rows={accessRows}
          done={lessonDone}
          taskNumber={taskNumber}
        />
      )}

      {slug !== 'm1-fundamental' && curriculum && curriculum.lessons.length > 0 && (
        <section className="portal-section portal-section-lessons">
          <div className="portal-section-head">
            <h2>{slug === 'm1-fundamental' ? 'List of tasks' : 'Lessons'}</h2>
            <span className="portal-small portal-muted">
              {slug === 'm1-fundamental'
                ? `${tasksDone} of ${taskLessons.length} tasks done · ${curriculum.lessons.length} learning items`
                : `${state?.lessonsDone ?? 0} of ${curriculum.lessons.length} lessons done`}
              {' · '}
              {curriculum.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0)} min
            </span>
          </div>

          {/*
            * Lessons are grouped by their role in the course, not just listed.
            *
            * Seventeen consecutive links is a wall. The grouping is the thing a
            * member needs to know before they start: the first block is how the
            * course thinks, the second block proves the machine can be trusted,
            * and only then does the third block design a process. A study-lesson
            * carries its group on the study record, so the grouping cannot
            * drift out of step with the lesson itself.
            */}
          {lessonGroups.map((group) => (
            <div key={group.id} className="lesson-group">
              <div className="lesson-group-head">
                <h3>{group.title}</h3>
                <span className="portal-small portal-muted">{group.blurb}</span>
              </div>

              <ol className="portal-syllabus portal-lesson-list">
                {group.lessons.map(({ lesson, index, open, blockedBy }) => {
                  const done = lessonDone.has(`${slug}/${lesson.slug}`);
                  /*
                   * The first unfinished lesson is marked, so "where was I?" is
                   * answered on the page rather than by reading every checkmark.
                   */
                  const offer = lessonOffer(lesson);
                  const taskNo = taskNumber.get(lesson.slug);
                  const isNext =
                    !done &&
                    curriculum.lessons.findIndex(
                      (entry) => !lessonDone.has(`${slug}/${entry.slug}`),
                    ) === index;

                  /*
                   * A locked lesson is not a link.
                   *
                   * Rendering it as a link that redirects would teach the member
                   * to distrust the list; rendering it as an anchor that goes
                   * nowhere is worse. It is a row that says why, and what has to
                   * happen first.
                   */
                  /* The sign-off is readable before it unlocks: its check sheet is
                     the standard the member is being marked against. */
                  const readableLocked = !open && lesson.slug === 'process-sign-off';
                  if (readableLocked) {
                    return (
                      <li key={lesson.slug}>
                        <Link
                          className="portal-step portal-lesson"
                          href={`/portal/modules/${slug}/lessons/${lesson.slug}`}
                          data-done={done}
                        >
                          <span className="portal-step-mark" aria-hidden="true">
                            {done ? '✓' : String(index + 1)}
                          </span>
                          <div className="portal-step-main">
                            <strong>{lesson.title}</strong>
                            <span>{lesson.minutes} min · Reading · readable now, marked later</span>
                          </div>
                          <span className="portal-kind" data-kind="reading">
                            Reading
                          </span>
                          <span className="portal-row-side">Read →</span>
                        </Link>
                      </li>
                    );
                  }

                  if (!open) {
                    return (
                      <li key={lesson.slug}>
                        <div className="portal-step portal-lesson" data-locked="true">
                          <span className="portal-step-mark" aria-hidden="true">
                            &#128274;
                          </span>
                          <div className="portal-step-main">
                            <strong>
                              {offer.hasLab && taskNo
                                ? `Task ${String(taskNo).padStart(2, '0')} · ${lesson.title}`
                                : lesson.title}
                            </strong>
                            <span>
                              {lesson.minutes} min · opens when{' '}
                              {STAGE_NAME[blockedBy ?? 'foundation']}{' '}
                              {STAGE_VERB[blockedBy ?? 'foundation']} finished
                            </span>
                          </div>
                          <span className="portal-row-side">Locked</span>
                        </div>
                      </li>
                    );
                  }

                  return (
                    <li key={lesson.slug}>
                      <Link
                        className="portal-step portal-lesson"
                        href={`/portal/modules/${slug}/lessons/${lesson.slug}`}
                        data-done={done}
                        data-next={isNext}
                      >
                        <span className="portal-step-mark" aria-hidden="true">
                          {done ? '✓' : offer.hasLab && taskNo ? String(taskNo).padStart(2, '0') : String(index + 1)}
                        </span>
                        <div className="portal-step-main">
                          <strong>
                            {offer.hasLab && taskNo
                              ? `Task ${String(taskNo).padStart(2, '0')} · ${lesson.title}`
                              : lesson.title}
                          </strong>
                          <span>
                            {lesson.minutes} min · {offer.detail}
                            {lesson.studies.length > 0
                              ? ` · ${lesson.studies.map((study) => study.tab).join(', ')}`
                              : ''}
                          </span>
                        </div>
                        {/* The kind is also a badge, so the difference survives a
                            glance down the list without reading every line. */}
                        <span className="portal-kind" data-kind={offer.kind}>
                          {offer.kind === 'lab' ? 'Lab' : offer.kind === 'video' ? 'Video' : 'Reading'}
                        </span>
                        <span className="portal-row-side">
                          {isNext ? 'Continue →' : done ? 'Review →' : 'Start →'}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </section>
      )}

      <section className="portal-section" id="resources">
        <div className="portal-section-head">
          <h2>Module resources</h2>
          <Link href="/portal/library">Full library →</Link>
        </div>

        {documents.length === 0 && !quiz ? (
          <p className="portal-empty">
            Material for this module has not been published yet. Check the library for
            shared documents.
          </p>
        ) : (
          <div className="portal-syllabus">
            {documents.map((doc, index) => {
              const done = completedDocs.some((entry) => entry.id === doc.id);
              return (
                <Link
                  key={doc.id}
                  className="portal-step"
                  href={`/portal/documents/${doc.id}`}
                  data-done={done}
                >
                  <span className="portal-step-mark" aria-hidden="true">
                    {done ? '✓' : String(index + 1)}
                  </span>
                  <div className="portal-step-main">
                    <strong>{doc.title}</strong>
                    <span>
                      {doc.kind} · {fileLabel(doc.file_type)} · v{doc.version}
                      {done ? ' · opened' : ''}
                    </span>
                  </div>
                  <span className="portal-row-side">Open →</span>
                </Link>
              );
            })}

            {quiz && (
              <Link
                id="quiz"
                className="portal-step"
                href={`/portal/quiz/${quiz.slug}`}
                data-done={Boolean(attempt?.passed)}
              >
                <span className="portal-step-mark" aria-hidden="true">
                  {attempt?.passed ? '✓' : '★'}
                </span>
                <div className="portal-step-main">
                  <strong>{quiz.title}</strong>
                  <span>
                    Knowledge check · pass mark {quiz.pass_score}%
                    {attempt ? ` · best ${attempt.score}%` : ' · not attempted'}
                  </span>
                </div>
                <span className="portal-row-side">{attempt ? 'Retake →' : 'Start →'}</span>
              </Link>
            )}

            <Link className="portal-step" href="/portal/tools" data-done={false}>
              <span className="portal-step-mark" aria-hidden="true">⚙</span>
              <div className="portal-step-main">
                <strong>Engineering tools</strong>
                <span>Clamp force calculator — no spreadsheet needed</span>
              </div>
              <span className="portal-row-side">Open →</span>
            </Link>
          </div>
        )}

        <p className="portal-small portal-muted" style={{ marginTop: 10 }}>
          Scope, SOP and format documents are published by the trainer and always
          reflect the version used in the current intake.
        </p>
      </section>

      <div className="portal-grid portal-grid-2 portal-section">
        <section>
          <div className="portal-section-head">
            <h2>Knowledge check</h2>
          </div>

          <div className="portal-card">
            {quiz ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <strong style={{ fontSize: 14.5 }}>{quiz.title}</strong>
                  {attempt && (
                    <span className="portal-badge" data-tone={attempt.passed ? 'green' : 'orange'}>
                      Best {attempt.score}%
                    </span>
                  )}
                </div>
                <p className="portal-small portal-muted" style={{ margin: '0 0 14px' }}>
                  {quiz.description || 'Check your understanding of this module.'}
                  {' '}Pass mark {quiz.pass_score}%.
                </p>
                <Link className="portal-button" href={`/portal/quiz/${quiz.slug}`}>
                  {attempt ? 'Retake the quiz' : 'Start the quiz'}
                </Link>
              </>
            ) : (
              <p className="portal-small portal-muted" style={{ margin: 0 }}>
                No quiz has been published for this module yet.
              </p>
            )}
          </div>

          <div className="portal-section-head" style={{ marginTop: 24 }}>
            <h2>Your submissions</h2>
          </div>

          {moduleSubmissions.length === 0 ? (
            <p className="portal-empty">No practical work submitted for this module.</p>
          ) : (
            <div className="portal-rows">
              {moduleSubmissions.map((entry) => (
                <div key={entry.id} className="portal-row">
                  <div className="portal-row-main">
                    <strong>{entry.title}</strong>
                    <p>
                      Sent {formatDateTime(entry.created_at)}
                      {entry.feedback ? ` · Feedback: ${entry.feedback.slice(0, 80)}` : ''}
                    </p>
                  </div>
                  <span className="portal-badge" data-tone={entry.status === 'approved' ? 'green' : entry.status === 'rejected' ? 'red' : 'orange'}>
                    {entry.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div style={{ marginTop: 18 }}>
            <SubmissionForm moduleSlug={slug} />
          </div>
        </section>

        <section>
          <div className="portal-section-head">
            <h2>Module discussion</h2>
            <Link href={`/portal/forum?module=${slug}`}>Open forum →</Link>
          </div>

          {threads.length === 0 ? (
            <p className="portal-empty">
              No threads for this module yet. Start one in the forum and the trainer
              and other participants can answer.
            </p>
          ) : (
            <div className="portal-rows">
              {threads.map((thread) => (
                <Link
                  key={thread.id}
                  className="portal-row"
                  href={`/portal/forum/${thread.id}`}
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div className="portal-row-main">
                    <strong>{thread.title}</strong>
                    <p>{thread.author_name || 'Member'} · {thread.reply_count ?? 0} replies</p>
                  </div>
                  <span className="portal-row-side">{formatDay(thread.created_at)}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

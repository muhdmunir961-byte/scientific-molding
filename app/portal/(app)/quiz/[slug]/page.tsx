import Link from 'next/link';
import { notFound } from 'next/navigation';

import { bestAttempt, getQuiz } from '@/lib/portal/content';
import { currentAccess } from '@/lib/portal/guard';
import { findPortalModule } from '@/lib/portal/modules';

import QuizRunner from './QuizRunner';

export const dynamic = 'force-dynamic';

/**
 * Quiz page.
 *
 * The questions are mapped to `{ prompt, options }` here, dropping
 * `answer_index` and `explanation` before anything reaches the browser. That is
 * the whole point of grading on the server: there is no answer key in the page
 * source to read.
 */
export default async function QuizPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const access = await currentAccess();
  if (!access) return null;

  const { quiz, questions } = await getQuiz(slug);
  if (!quiz || !quiz.published) notFound();

  const module = quiz.module_slug ? findPortalModule(quiz.module_slug) : null;
  const previous = await bestAttempt(access.user.id, quiz.id);

  const safeQuestions = questions.map((question) => ({
    prompt: question.prompt,
    options: JSON.parse(question.options_json) as string[],
  }));

  return (
    <>
      <Link className="portal-back" href={module ? `/portal/modules/${module.slug}` : '/portal/modules'}>
        ← {module ? module.title : 'Modules'}
      </Link>

      <p className="portal-eyebrow">Knowledge check</p>
      <h1 className="portal-title">{quiz.title}</h1>
      <p className="portal-lead">
        {quiz.description || 'Answer all questions, then submit to see your score.'}{' '}
        Pass mark {quiz.pass_score}%.
        {previous ? ` Your best so far is ${previous.score}%.` : ''}
      </p>

      {safeQuestions.length === 0 ? (
        <p className="portal-empty">This quiz has no questions yet.</p>
      ) : (
        <QuizRunner
          slug={quiz.slug}
          passScore={quiz.pass_score}
          questions={safeQuestions}
        />
      )}
    </>
  );
}

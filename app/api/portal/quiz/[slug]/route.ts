/**
 * POST /api/portal/quiz/[slug] — grade one attempt.
 *
 * ── Why grading happens on the server ────────────────────────────────────
 * The correct index never leaves the database on the GET: the page receives the
 * prompts and options only. Grading here means a member cannot read the answers
 * out of the page source, and a submitted answer set is checked against the
 * stored key rather than a value the browser supplied.
 */

import { NextResponse } from 'next/server';

import { requireActiveMember } from '@/lib/portal/guard';
import { getQuiz, recordAttempt } from '@/lib/portal/content';

export const runtime = 'nodejs';

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  const guard = await requireActiveMember();
  if (guard.response) return guard.response;

  const { slug } = await context.params;
  const { quiz, questions } = await getQuiz(slug);

  if (!quiz || !quiz.published) {
    return NextResponse.json({ ok: false, error: 'Quiz not found.' }, { status: 404 });
  }

  let answers: unknown;
  try {
    const input = (await request.json()) as { answers?: unknown };
    answers = input.answers;
  } catch {
    answers = null;
  }

  if (!Array.isArray(answers) || answers.length !== questions.length) {
    return NextResponse.json(
      { ok: false, error: 'Answer every question before submitting.' },
      { status: 400 },
    );
  }

  let correct = 0;
  const chosen: number[] = [];

  questions.forEach((question, index) => {
    const raw = answers[index];
    const value = typeof raw === 'number' && Number.isInteger(raw) ? raw : -1;
    chosen.push(value);
    if (value === question.answer_index) correct += 1;
  });

  const total = questions.length;
  const score = total === 0 ? 0 : Math.round((correct / total) * 100);
  const passed = score >= quiz.pass_score;

  await recordAttempt({
    quizId: quiz.id,
    userId: guard.access.user.id,
    score,
    total,
    passed,
    answers: chosen,
  });

  return NextResponse.json({
    ok: true,
    score,
    correct,
    total,
    passed,
    passScore: quiz.pass_score,
    review: questions.map((question, index) => ({
      prompt: question.prompt,
      chosen: chosen[index] ?? -1,
      answer: question.answer_index,
      explanation: question.explanation,
    })),
  });
}

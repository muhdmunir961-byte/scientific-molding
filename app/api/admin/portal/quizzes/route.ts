/**
 * GET    /api/admin/portal/quizzes — every quiz with its questions and answers.
 * POST   /api/admin/portal/quizzes — create a quiz.
 * PATCH  /api/admin/portal/quizzes — update fields and/or replace the questions.
 * DELETE /api/admin/portal/quizzes?id=… — remove.
 *
 * This is the one admin API that returns answer keys. It is behind the same
 * session guard as every other admin route, and the member-facing quiz route
 * never imports these shapes.
 */

import { NextResponse } from 'next/server';

import { requireSession } from '@/lib/admin/guard';
import {
  createQuiz,
  deleteQuiz,
  getQuizById,
  listQuizzes,
  replaceQuestions,
  updateQuiz,
} from '@/lib/portal/content';
import { audit } from '@/lib/portal/users';

export const runtime = 'nodejs';

interface QuestionInput {
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

/** Validate the question array the editor sends. */
function parseQuestions(value: unknown): QuestionInput[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (value.length > 60) return null;

  const parsed: QuestionInput[] = [];

  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) return null;
    const row = entry as Record<string, unknown>;

    const prompt = typeof row.prompt === 'string' ? row.prompt.trim() : '';
    if (prompt.length < 5 || prompt.length > 500) return null;

    if (!Array.isArray(row.options)) return null;
    const options = row.options
      .map((option) => (typeof option === 'string' ? option.trim() : ''))
      .filter((option) => option.length > 0);
    if (options.length < 2 || options.length > 6) return null;

    const answerIndex =
      typeof row.answerIndex === 'number' && Number.isInteger(row.answerIndex)
        ? row.answerIndex
        : -1;
    if (answerIndex < 0 || answerIndex >= options.length) return null;

    const explanation = typeof row.explanation === 'string' ? row.explanation.trim().slice(0, 800) : '';

    parsed.push({ prompt, options, answerIndex, explanation });
  }

  return parsed;
}

export async function GET(): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  const quizzes = await listQuizzes(false);
  const detailed = await Promise.all(
    quizzes.map(async (quiz) => {
      const { questions } = await getQuizById(quiz.id);
      return {
        ...quiz,
        questions: questions.map((question) => ({
          prompt: question.prompt,
          options: JSON.parse(question.options_json) as string[],
          answerIndex: question.answer_index,
          explanation: question.explanation,
        })),
      };
    }),
  );

  return NextResponse.json({ ok: true, quizzes: detailed });
}

export async function POST(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const moduleSlug = typeof body.moduleSlug === 'string' ? body.moduleSlug : '';

  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(slug)) {
    return NextResponse.json(
      { ok: false, error: 'The slug must be lowercase letters, numbers and dashes (3–60).' },
      { status: 400 },
    );
  }
  if (title.length < 3 || title.length > 160) {
    return NextResponse.json({ ok: false, error: 'The title must be 3–160 characters.' }, { status: 400 });
  }

  const questions = parseQuestions(body.questions);
  if (!questions) {
    return NextResponse.json(
      { ok: false, error: 'Each question needs a prompt, 2–6 options and a valid answer index.' },
      { status: 400 },
    );
  }

  const passScore = typeof body.passScore === 'number' ? Math.min(100, Math.max(0, Math.round(body.passScore))) : 70;

  try {
    const id = await createQuiz({
      slug,
      moduleSlug,
      title,
      description: typeof body.description === 'string' ? body.description.slice(0, 600) : '',
      passScore,
      published: body.published !== false,
      questions,
    });

    await audit('admin', 'quiz.create', title);
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('UNIQUE')) {
      return NextResponse.json({ ok: false, error: 'That slug is already used by another quiz.' }, { status: 409 });
    }
    throw error;
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id : '';
  if (!id) return NextResponse.json({ ok: false, error: 'Quiz id is required.' }, { status: 400 });

  const { quiz } = await getQuizById(id);
  if (!quiz) return NextResponse.json({ ok: false, error: 'Quiz not found.' }, { status: 404 });

  await updateQuiz(id, {
    title: typeof body.title === 'string' ? body.title.slice(0, 160) : undefined,
    description: typeof body.description === 'string' ? body.description.slice(0, 600) : undefined,
    moduleSlug: typeof body.moduleSlug === 'string' ? body.moduleSlug : undefined,
    passScore: typeof body.passScore === 'number' ? Math.min(100, Math.max(0, Math.round(body.passScore))) : undefined,
    published: typeof body.published === 'boolean' ? body.published : undefined,
  });

  if (body.questions !== undefined) {
    const questions = parseQuestions(body.questions);
    if (!questions) {
      return NextResponse.json(
        { ok: false, error: 'Each question needs a prompt, 2–6 options and a valid answer index.' },
        { status: 400 },
      );
    }
    await replaceQuestions(id, questions);
  }

  await audit('admin', 'quiz.update', quiz.title);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!id) return NextResponse.json({ ok: false, error: 'Quiz id is required.' }, { status: 400 });

  await deleteQuiz(id);
  await audit('admin', 'quiz.delete', id);
  return NextResponse.json({ ok: true });
}

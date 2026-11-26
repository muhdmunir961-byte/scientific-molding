/**
 * POST /api/portal/posts — open a forum thread.
 *
 * Bodies are plain text and rendered by React, which escapes them. Length caps
 * keep one post from filling the datastore; they are generous enough that a
 * genuine technical write-up with a table pasted in still fits.
 */

import { NextResponse } from 'next/server';

import { requireActiveMember } from '@/lib/portal/guard';
import { createPost } from '@/lib/portal/content';

export const runtime = 'nodejs';

interface Body {
  title?: unknown;
  body?: unknown;
  moduleSlug?: unknown;
  category?: unknown;
}

export async function POST(request: Request): Promise<NextResponse> {
  const guard = await requireActiveMember();
  if (guard.response) return guard.response;

  let input: Body;
  try {
    input = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  const moduleSlug = typeof input.moduleSlug === 'string' ? input.moduleSlug : '';
  const category = typeof input.category === 'string' ? input.category : 'general';

  if (title.length < 6 || title.length > 140) {
    return NextResponse.json(
      { ok: false, error: 'Give the thread a title between 6 and 140 characters.' },
      { status: 400 },
    );
  }
  if (body.length < 10 || body.length > 8000) {
    return NextResponse.json(
      { ok: false, error: 'Write between 10 and 8000 characters.' },
      { status: 400 },
    );
  }

  const id = await createPost({
    userId: guard.access.user.id,
    title,
    body,
    moduleSlug: moduleSlug.slice(0, 80),
    category: category.slice(0, 40),
  });

  return NextResponse.json({ ok: true, id });
}

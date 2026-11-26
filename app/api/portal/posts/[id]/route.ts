/**
 * POST /api/portal/posts/[id] — reply to a thread.
 * DELETE                  — remove your own thread.
 */

import { NextResponse } from 'next/server';

import { canModerate, requireActiveMember } from '@/lib/portal/guard';
import { createReply, getPost, moderatePost } from '@/lib/portal/content';

export const runtime = 'nodejs';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const guard = await requireActiveMember();
  if (guard.response) return guard.response;

  const { id } = await context.params;

  let body = '';
  try {
    const input = (await request.json()) as { body?: unknown };
    body = typeof input.body === 'string' ? input.body.trim() : '';
  } catch {
    body = '';
  }

  if (body.length < 2 || body.length > 4000) {
    return NextResponse.json(
      { ok: false, error: 'Write between 2 and 4000 characters.' },
      { status: 400 },
    );
  }

  const created = await createReply({
    postId: id,
    userId: guard.access.user.id,
    body,
  });

  if (!created) {
    return NextResponse.json(
      { ok: false, error: 'This thread is locked or no longer exists.' },
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const guard = await requireActiveMember();
  if (guard.response) return guard.response;

  const { id } = await context.params;
  const { post } = await getPost(id);

  if (!post) {
    return NextResponse.json({ ok: false, error: 'Thread not found.' }, { status: 404 });
  }

  const owns = post.user_id === guard.access.user.id;
  if (!owns && !canModerate(guard.access.user)) {
    return NextResponse.json({ ok: false, error: 'Not allowed.' }, { status: 403 });
  }

  await moderatePost(id, 'delete');
  return NextResponse.json({ ok: true });
}

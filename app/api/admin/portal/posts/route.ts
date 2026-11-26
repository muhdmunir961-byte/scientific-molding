/**
 * GET  /api/admin/portal/posts — threads for moderation.
 * POST /api/admin/portal/posts — pin, lock or delete a thread.
 */

import { NextResponse } from 'next/server';

import { requireSession } from '@/lib/admin/guard';
import { getPost, listPosts, moderatePost } from '@/lib/portal/content';
import { audit } from '@/lib/portal/users';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  return NextResponse.json({ ok: true, posts: await listPosts(200) });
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

  const id = typeof body.id === 'string' ? body.id : '';
  const action = body.action;

  if (!id) return NextResponse.json({ ok: false, error: 'Thread id is required.' }, { status: 400 });
  if (action !== 'pin' && action !== 'unpin' && action !== 'lock' && action !== 'unlock' && action !== 'delete') {
    return NextResponse.json({ ok: false, error: 'Unknown moderation action.' }, { status: 400 });
  }

  const { post } = await getPost(id);
  if (!post) return NextResponse.json({ ok: false, error: 'Thread not found.' }, { status: 404 });

  await moderatePost(id, action);
  await audit('admin', `post.${action}`, post.title);

  return NextResponse.json({ ok: true });
}

import Link from 'next/link';
import { notFound } from 'next/navigation';

import { getPost } from '@/lib/portal/content';
import { formatDateTime, initials } from '@/lib/portal/format';
import { canModerate, currentAccess } from '@/lib/portal/guard';
import { findPortalModule } from '@/lib/portal/modules';

import DeleteThreadButton from './DeleteThreadButton';
import ReplyForm from './ReplyForm';

export const dynamic = 'force-dynamic';

/** One discussion with its replies. */
export default async function ThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const access = await currentAccess();
  if (!access) return null;

  const { post, replies } = await getPost(id);
  if (!post) notFound();

  const module = post.module_slug ? findPortalModule(post.module_slug) : null;
  const canDelete = post.user_id === access.user.id || canModerate(access.user);

  return (
    <>
      <Link className="portal-back" href="/portal/forum">
        ← Forum
      </Link>

      <article className="portal-card portal-post">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {module ? (
            <Link href={`/portal/forum?module=${module.slug}`} className="portal-badge" style={{ textDecoration: 'none' }}>
              {module.title}
            </Link>
          ) : (
            <span className="portal-badge">General</span>
          )}
          {post.pinned ? <span className="portal-badge" data-tone="dark">Pinned</span> : null}
          {post.locked ? <span className="portal-badge">Locked</span> : null}
          <span className="portal-small portal-muted" style={{ marginLeft: 'auto' }}>
            {formatDateTime(post.created_at)}
          </span>
        </div>

        <h1>{post.title}</h1>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {post.author_picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="portal-avatar" src={post.author_picture} alt="" width={28} height={28} />
          ) : (
            <span className="portal-avatar-fallback" aria-hidden="true" style={{ width: 28, height: 28, fontSize: 11 }}>
              {initials(post.author_name || 'Member')}
            </span>
          )}
          <span className="portal-small">{post.author_name || 'Member'}</span>
        </div>

        <p className="portal-post-body">{post.body}</p>
      </article>

      <section className="portal-section">
        <div className="portal-section-head">
          <h2>
            {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
          </h2>
          {canDelete && <DeleteThreadButton id={post.id} />}
        </div>

        {replies.length === 0 ? (
          <p className="portal-empty">No replies yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: 0 }}>
            {replies.map((reply) => (
              <div key={reply.id} className="portal-reply">
                {reply.author_picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="portal-avatar" src={reply.author_picture} alt="" width={32} height={32} />
                ) : (
                  <span className="portal-avatar-fallback" aria-hidden="true">
                    {initials(reply.author_name || 'Member')}
                  </span>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
                    <strong style={{ fontSize: 13 }}>{reply.author_name || 'Member'}</strong>
                    <span className="portal-small portal-muted">{formatDateTime(reply.created_at)}</span>
                  </div>
                  <p className="portal-reply-body">{reply.body}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {post.locked ? (
          <p className="portal-notice" style={{ marginTop: 18 }}>
            This thread is locked. Contact the trainer if it needs to be reopened.
          </p>
        ) : (
          <div style={{ marginTop: 20 }}>
            <ReplyForm postId={post.id} />
          </div>
        )}
      </section>
    </>
  );
}

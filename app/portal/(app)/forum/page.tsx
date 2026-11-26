import Link from 'next/link';

import { listPosts, listPostsForModule } from '@/lib/portal/content';
import { formatDateTime } from '@/lib/portal/format';
import { findPortalModule } from '@/lib/portal/modules';

import NewThreadForm from './NewThreadForm';

export const dynamic = 'force-dynamic';

/** The community board: threads, newest first, pinned on top. */
export default async function ForumPage({
  searchParams,
}: {
  searchParams: Promise<{ module?: string }>;
}) {
  const { module: moduleSlug } = await searchParams;
  const module = moduleSlug ? findPortalModule(moduleSlug) : null;

  const posts = module ? await listPostsForModule(module.slug, 100) : await listPosts(100);

  return (
    <>
      <p className="portal-eyebrow">Community</p>
      <h1 className="portal-title">Forum</h1>
      <p className="portal-lead">
        Ask a question, share what a trial showed, or compare notes with other
        engineers working through the same module. Keep it technical and specific —
        a symptom, a setting and a measurement are worth more than an opinion.
      </p>

      {module && (
        <div className="portal-notice" style={{ marginBottom: 18 }}>
          Showing threads for <strong>{module.title}</strong>.{' '}
          <Link href="/portal/forum" style={{ color: 'inherit' }}>Show all</Link>
        </div>
      )}

      <NewThreadForm defaultModule={module?.slug ?? ''} />

      <div className="portal-section">
        {posts.length === 0 ? (
          <p className="portal-empty">
            No threads yet. Start the first one — the trainer reads this board.
          </p>
        ) : (
          <div className="portal-rows">
            {posts.map((post) => {
              const postModule = post.module_slug ? findPortalModule(post.module_slug) : null;
              return (
                <Link
                  key={post.id}
                  className="portal-row"
                  href={`/portal/forum/${post.id}`}
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div className="portal-row-main">
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                      {post.pinned ? <span className="portal-badge" data-tone="dark">Pinned</span> : null}
                      {post.locked ? <span className="portal-badge">Locked</span> : null}
                      {postModule ? <span className="portal-badge">{postModule.title}</span> : null}
                    </div>
                    <strong>{post.title}</strong>
                    <p>
                      {post.author_name || 'Member'}
                      {' · '}
                      {post.reply_count ?? 0} {(post.reply_count ?? 0) === 1 ? 'reply' : 'replies'}
                      {post.category && post.category !== 'general' ? ` · ${post.category}` : ''}
                    </p>
                  </div>
                  <span className="portal-row-side">{formatDateTime(post.created_at)}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

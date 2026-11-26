'use client';

/**
 * Forum moderation.
 *
 * Pin a thread that answers a common question, lock one that has run its
 * course, delete spam. There is no edit: a trainer who wants to correct a post
 * replies to it, which keeps the record honest.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

interface Post {
  id: string;
  title: string;
  user_id: string;
  module_slug: string;
  category: string;
  pinned: number;
  locked: number;
  created_at: string;
  author_name?: string;
  reply_count?: number;
}

export default function ForumManager() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<{ tone: string; text: string } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/portal/posts');
    const body = (await response.json()) as { ok?: boolean; posts?: Post[]; error?: string };
    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'Could not load threads.' });
      return;
    }
    setPosts(body.posts ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(post: Post, action: 'pin' | 'unpin' | 'lock' | 'unlock' | 'delete') {
    if (action === 'delete' && !window.confirm(`Delete "${post.title}" and all its replies?`)) return;
    setBusy(post.id);

    const response = await fetch('/api/admin/portal/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: post.id, action }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: string };

    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'That action failed.' });
    } else {
      setNotice({ tone: 'ok', text: `Thread ${action}.` });
      await load();
    }

    setBusy('');
  }

  return (
    <>
      {notice && <p className="ap-note" data-tone={notice.tone} role="status">{notice.text}</p>}

      <div className="ap-table-wrap" style={{ marginTop: 18 }}>
        <table className="ap-table">
          <thead>
            <tr>
              <th>Thread</th>
              <th>Author</th>
              <th>Module</th>
              <th>Replies</th>
              <th>State</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {posts.length === 0 && <tr><td colSpan={6} className="ap-empty">No threads yet.</td></tr>}

            {posts.map((post) => (
              <tr key={post.id}>
                <td>
                  <div className="ap-name">{post.title}</div>
                  <div className="ap-email">{post.created_at.slice(0, 10)}</div>
                </td>
                <td>{post.author_name || 'Member'}</td>
                <td>{post.module_slug || 'General'}</td>
                <td>{post.reply_count ?? 0}</td>
                <td>
                  {post.pinned ? <span className="ap-chip" data-tone="orange">pinned</span> : null}
                  {post.locked ? <span className="ap-chip">locked</span> : null}
                  {!post.pinned && !post.locked ? <span className="admin-muted">open</span> : null}
                </td>
                <td>
                  <div className="ap-actions">
                    <Link className="ap-button" href={`/portal/forum/${post.id}`} target="_blank">
                      View
                    </Link>
                    <button type="button" className="ap-button" disabled={busy === post.id} onClick={() => void act(post, post.pinned ? 'unpin' : 'pin')}>
                      {post.pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button type="button" className="ap-button" disabled={busy === post.id} onClick={() => void act(post, post.locked ? 'unlock' : 'lock')}>
                      {post.locked ? 'Unlock' : 'Lock'}
                    </button>
                    <button type="button" className="ap-button" data-variant="danger" disabled={busy === post.id} onClick={() => void act(post, 'delete')}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

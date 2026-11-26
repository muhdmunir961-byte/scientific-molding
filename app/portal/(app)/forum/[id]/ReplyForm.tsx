'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Reply composer for one thread. */
export default function ReplyForm({ postId }: { postId: string }) {
  const router = useRouter();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      const response = await fetch(`/api/portal/posts/${postId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok || !result.ok) {
        setError(result.error ?? 'The reply could not be posted.');
        setBusy(false);
        return;
      }

      setBody('');
      setBusy(false);
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection.');
      setBusy(false);
    }
  }

  return (
    <form className="portal-form" onSubmit={submit}>
      <div className="portal-field">
        <label htmlFor="reply-body">Add a reply</label>
        <textarea
          id="reply-body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Answer the question, add evidence, or ask for the missing detail."
          required
          minLength={2}
          maxLength={4000}
        />
      </div>

      {error && <div className="portal-notice" data-tone="error" role="alert">{error}</div>}

      <div>
        <button className="portal-button" type="submit" disabled={busy || body.trim().length < 2}>
          {busy ? 'Posting…' : 'Post reply'}
        </button>
      </div>
    </form>
  );
}

'use client';

/**
 * Lesson footer: mark complete and move on.
 *
 * Marking complete navigates immediately. A separate "save" step would leave
 * members on a finished lesson wondering what to do next, which is the exact
 * friction the portal is meant to remove.
 */

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function LessonActions({
  moduleSlug,
  lessonSlug,
  itemLabel = 'lesson',
  alreadyDone,
  nextHref,
  previousHref,
}: {
  moduleSlug: string;
  lessonSlug: string;
  itemLabel?: 'task' | 'lesson';
  alreadyDone: boolean;
  nextHref: string;
  previousHref: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(alreadyDone);

  async function complete(andNext: boolean) {
    setBusy(true);
    try {
      await fetch('/api/portal/progress/lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleSlug, lessonSlug }),
      });
      setDone(true);
      if (andNext) router.push(nextHref);
      else router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lesson-actions">
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="portal-button"
          onClick={() => void complete(true)}
          disabled={busy}
        >
          {busy ? 'Saving…' : done ? `Next ${itemLabel} →` : `Mark ${itemLabel} complete and continue →`}
        </button>

        {!done && (
          <button
            type="button"
            className="portal-button portal-button-secondary"
            onClick={() => void complete(false)}
            disabled={busy}
          >
            Mark complete only
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
        {previousHref && (
          <a className="portal-button portal-button-ghost" href={previousHref}>
            ← Previous
          </a>
        )}
      </div>
    </div>
  );
}

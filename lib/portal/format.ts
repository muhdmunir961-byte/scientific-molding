/**
 * Small formatters shared by portal pages.
 *
 * Kept in one place so a timestamp looks the same in a table, a thread and an
 * email-ish card. `en-GB` is deliberate: the trainer and most participants are
 * in Malaysia, where `3 March 2026` reads unambiguously and `03/04` does not.
 */

/** ISO timestamp → `3 Mar 2026, 14:05`. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kuala_Lumpur',
  });
}

/** ISO timestamp → `3 Mar 2026`. */
export function formatDay(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kuala_Lumpur',
  });
}

/** Initials for an avatar fallback. */
export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'M'
  );
}

/** A file extension shown as a small uppercase label. */
export function fileLabel(fileType: string): string {
  const value = fileType.trim().toLowerCase();
  if (!value) return 'FILE';
  return value.slice(0, 5).toUpperCase();
}

/**
 * Admin charts.
 *
 * ── Why CSS bars and not a chart library ───────────────────────────────
 * Five small bar charts do not justify a dependency, a bundle and a hydration
 * boundary. These are server-rendered divs with widths, so they work with
 * JavaScript disabled, print, and read correctly to a screen reader through the
 * text labels beside each bar.
 *
 * ── Why every chart carries its numbers as text ────────────────────────
 * A bar is a visual encoding of a value. Without the value written out, the
 * chart is decorative for anyone using a screen reader or viewing it in a
 * monochrome print. The label and the count are always present; the bar is the
 * secondary cue.
 */

import type { ChartDatum, PortalAnalytics } from '@/lib/portal/analytics';

const BAR_COLOURS = ['#e8631c', '#2f7d4f', '#3b6ea5', '#b23a2f', '#7a5a17', '#6b6b63'];

/** Horizontal bar list. */
function BarList({ title, data, unit }: { title: string; data: ChartDatum[]; unit?: string }) {
  const max = Math.max(1, ...data.map((entry) => entry.value));

  return (
    <section className="admin-card" aria-label={title}>
      <h2 className="admin-card-title" style={{ marginBottom: 14 }}>{title}</h2>

      {data.length === 0 ? (
        <p className="admin-muted" style={{ fontSize: '0.8125rem', margin: 0 }}>No data yet.</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
          {data.map((entry, index) => (
            <li key={entry.label}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: '0.75rem', marginBottom: 4 }}>
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {entry.label}
                </span>
                <strong style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                  {entry.value}{unit ?? ''}
                </strong>
              </div>
              <div
                style={{ height: 8, borderRadius: 999, background: '#f1eee7', overflow: 'hidden' }}
                role="img"
                aria-label={`${entry.label}: ${entry.value}${unit ?? ''}${entry.detail ? ` (${entry.detail})` : ''}`}
              >
                <div
                  style={{
                    width: `${Math.max(2, Math.round((entry.value / max) * 100))}%`,
                    height: '100%',
                    borderRadius: 999,
                    background: BAR_COLOURS[index % BAR_COLOURS.length],
                  }}
                />
              </div>
              {entry.detail && (
                <div className="admin-muted" style={{ fontSize: '0.6875rem', marginTop: 3 }}>{entry.detail}</div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Fourteen-day forum activity, as columns. */
function ActivityChart({ data }: { data: { day: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((entry) => entry.count));
  const total = data.reduce((sum, entry) => sum + entry.count, 0);

  return (
    <section className="admin-card" aria-label="Forum activity, last 14 days">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'baseline' }}>
        <h2 className="admin-card-title" style={{ margin: 0 }}>Forum activity</h2>
        <span className="admin-muted" style={{ fontSize: '0.75rem' }}>{total} thread{total === 1 ? '' : 's'} · 14 days</span>
      </div>

      <div
        style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 96, marginTop: 18 }}
        role="img"
        aria-label={`Forum threads per day, last 14 days. Total ${total}.`}
      >
        {data.map((entry) => (
          <div key={entry.day} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <div
              title={`${entry.day}: ${entry.count}`}
              style={{
                width: '100%',
                maxWidth: 26,
                height: entry.count === 0 ? 2 : Math.max(6, (entry.count / max) * 72),
                borderRadius: 4,
                background: entry.count === 0 ? '#e6e1d7' : '#e8631c',
              }}
            />
            <span className="admin-muted" style={{ fontSize: '0.5625rem', whiteSpace: 'nowrap' }}>
              {entry.day.slice(8)}
            </span>
          </div>
        ))}
      </div>

      <p className="admin-hint" style={{ marginTop: 12 }}>
        Columns are days of the month; a flat tick means no thread that day.
      </p>
    </section>
  );
}

export default function PortalCharts({ data }: { data: PortalAnalytics }) {
  const { totals } = data;

  const cards = [
    { label: 'Members', value: totals.members, sub: `${totals.pending} awaiting approval` },
    { label: 'Published documents', value: totals.documents, sub: 'library' },
    { label: 'Quizzes', value: totals.quizzes, sub: 'live' },
    { label: 'Submissions', value: totals.submissions, sub: 'practical work' },
    { label: 'Forum threads', value: totals.threads, sub: 'discussions' },
  ];

  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: 12,
          margin: '20px 0',
        }}
      >
        {cards.map((card) => (
          <div key={card.label} className="admin-card" style={{ padding: '14px 16px' }}>
            <div style={{ fontFamily: 'var(--font-poppins)', fontSize: 24, letterSpacing: '-0.02em' }}>
              {card.value}
            </div>
            <div style={{ fontSize: '0.75rem', marginTop: 2 }}>{card.label}</div>
            <div className="admin-muted" style={{ fontSize: '0.6875rem', marginTop: 2 }}>{card.sub}</div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 14,
          marginBottom: 26,
        }}
      >
        <BarList title="Members by status" data={data.members} />
        <BarList title="Submissions by status" data={data.submissions} />
        <BarList title="Library by type" data={data.documents} />
        <BarList title="Average quiz score" data={data.quizScores} unit="%" />
        <ActivityChart data={data.activity} />
      </div>
    </>
  );
}

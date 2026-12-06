'use client';

/**
 * Spreadsheet preview.
 *
 * ── Why generated JSON rather than a runtime parser ─────────────────────
 * `scripts/build-sheet-previews.mjs` turns the first sheets of each workbook
 * into row arrays at build time. Rendering them is then plain markup: no unzip,
 * no XML parsing, no extra dependency in the request path.
 *
 * Tab names come from the workbook, so a member sees "Calculator V2" or
 * "Task 1", not "Sheet 1".
 */

import { useState } from 'react';

import clampForce from '@/content/portal/sheets/clamp-force.json';
import jstP1v2 from '@/content/portal/sheets/jst-p1v2.json';
import practicalJst from '@/content/portal/sheets/practical-jst.json';

interface Sheet {
  title: string;
  rows: string[][];
}

interface Preview {
  key: string;
  sheets: Sheet[];
}

/** Pick the generated preview that belongs to this document. */
function previewFor(fileUrl: string): Preview | null {
  if (fileUrl.includes('clamp-force')) return clampForce as Preview;
  if (fileUrl.includes('practical-jst')) return practicalJst as Preview;
  if (fileUrl.includes('jst-p1v2')) return jstP1v2 as Preview;
  return null;
}

function isNumber(value: string): boolean {
  return value !== '' && /^-?\d+(\.\d+)?$/.test(value);
}

export default function SheetPreview({
  title,
  fileUrl,
}: {
  title: string;
  documentId: string;
  fileUrl: string;
}) {
  const preview = previewFor(fileUrl);
  const [active, setActive] = useState(0);

  if (!preview) {
    return (
      <div className="portal-card">
        <p className="portal-small" style={{ margin: 0 }}>
          A read-only preview has not been generated for this workbook yet. The
          trainer can still share it directly if you ask.
        </p>
      </div>
    );
  }

  const sheet = preview.sheets[active] ?? preview.sheets[0];
  if (!sheet) return null;

  return (
    <div className="portal-viewer">
      <div className="portal-viewer-head">
        <strong>{title}</strong>
        <span className="portal-badge">Read-only preview</span>
        <span className="portal-small portal-muted" style={{ marginLeft: 'auto' }}>
          First {sheet.rows.length} rows · full workbook on request
        </span>
      </div>

      <div className="portal-sheet-tabs" role="tablist" aria-label="Workbook sheets">
        {preview.sheets.map((entry, index) => (
          <button
            key={entry.title}
            type="button"
            role="tab"
            aria-selected={index === active}
            aria-pressed={index === active}
            onClick={() => setActive(index)}
          >
            {entry.title}
          </button>
        ))}
      </div>

      <div className="portal-table-wrap" role="tabpanel" aria-label={sheet.title}>
        <table className="portal-table">
          <tbody>
            {sheet.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} data-numeric={isNumber(cell)}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

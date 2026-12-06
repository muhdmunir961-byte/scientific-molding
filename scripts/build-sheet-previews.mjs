#!/usr/bin/env node
/**
 * Build read-only spreadsheet previews for the portal.
 *
 * The trainer's practical workbooks are Excel files. A browser cannot render
 * `.xlsx` inline, and handing the member a download link is exactly the
 * experience the portal is trying to avoid. This turns the first sheets into
 * small row arrays that the portal renders as tables.
 *
 * ── Why a build script and not a runtime parser ─────────────────────────
 * Parsing xlsx at request time would need an unzip + XML pipeline inside the
 * Next.js server, on every page view, for files that never change. Doing it
 * once here keeps the runtime dependency-free and the page a plain table.
 *
 * ── Why the output is capped ────────────────────────────────────────────
 * The calculator sheet is mostly formulas and labels; 200 rows × 16 columns is
 * enough to read and explain it. The workbook itself stays the source of truth.
 *
 * Usage:
 *   node scripts/build-sheet-previews.mjs
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = process.argv[2] ?? '.attachments';
const OUT = join(process.cwd(), 'content', 'portal', 'sheets');
const MAX_ROWS = 200;
const MAX_COLS = 16;

const FILES = [
  ['1795722135501650_6_clamp force calculator v2026 Hafiedzzul.xlsx', 'clamp-force'],
  ['1795722135501650_7_SIM practical JST Okt26.xlsx', 'practical-jst'],
  ['1795722135501650_8_SIM JST P1v2 010426.xlsx', 'jst-p1v2'],
];

function readEntry(file, entry) {
  try {
    return execFileSync('unzip', ['-p', file, entry], { maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
  } catch {
    return '';
  }
}

function decodeXml(text) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&');
}

function parseSharedStrings(xml) {
  const strings = [];
  const items = xml.match(/<si>[\s\S]*?<\/si>/g) ?? [];
  for (const item of items) {
    const parts = [...item.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((match) => decodeXml(match[1]));
    strings.push(parts.join(''));
  }
  return strings;
}

function columnIndex(ref) {
  const letters = (ref.match(/^[A-Z]+/) ?? ['A'])[0];
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  return index - 1;
}

function parseSheet(xml, shared) {
  const rows = [];
  const rowMatches = xml.match(/<row[^>]*>[\s\S]*?<\/row>/g) ?? [];

  for (const row of rowMatches.slice(0, MAX_ROWS)) {
    const cells = [];
    const cellMatches = row.match(/<c[^>]*>[\s\S]*?<\/c>/g) ?? [];

    for (const cell of cellMatches) {
      const ref = (cell.match(/r="([A-Z]+\d+)"/) ?? [])[1] ?? '';
      const column = columnIndex(ref);
      if (column < 0 || column >= MAX_COLS) continue;

      const type = (cell.match(/t="([^"]+)"/) ?? [])[1] ?? '';
      let value = '';

      if (type === 's') {
        const index = Number((cell.match(/<v>([\s\S]*?)<\/v>/) ?? [])[1] ?? -1);
        value = shared[index] ?? '';
      } else if (type === 'inlineStr') {
        value = [...cell.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1])).join('');
      } else {
        value = decodeXml((cell.match(/<v>([\s\S]*?)<\/v>/) ?? [])[1] ?? '');
      }

      cells[column] = value.replace(/\s+/g, ' ').trim();
    }

    const last = cells.reduce((acc, _, index) => (cells[index] ? index : acc), -1);
    rows.push(Array.from({ length: last + 1 }, (_, index) => cells[index] ?? ''));
  }

  return rows.filter((row) => row.some((cell) => cell !== ''));
}

mkdirSync(OUT, { recursive: true });

for (const [name, key] of FILES) {
  const file = join(SRC, name);
  const workbook = readEntry(file, 'xl/workbook.xml');
  const rels = readEntry(file, 'xl/_rels/workbook.xml.rels');
  const shared = parseSharedStrings(readEntry(file, 'xl/sharedStrings.xml'));

  const relMap = new Map(
    [...rels.matchAll(/<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map((match) => [
      match[1],
      match[2].replace(/^\/?xl\//, ''),
    ]),
  );

  const sheets = [];
  for (const match of workbook.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"[^>]*\/>/g)) {
    const title = decodeXml(match[1]);
    const target = relMap.get(match[2]);
    if (!target) continue;
    const xml = readEntry(file, `xl/${target}`);
    if (!xml) continue;
    sheets.push({ title, rows: parseSheet(xml, shared) });
    if (sheets.length >= 6) break;
  }

  const payload = { key, sheets };
  writeFileSync(join(OUT, `${key}.json`), JSON.stringify(payload));
  const cells = sheets.reduce((sum, sheet) => sum + sheet.rows.length, 0);
  console.log(`${key}: ${sheets.length} sheets, ${cells} rows`);
}

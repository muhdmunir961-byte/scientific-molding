#!/usr/bin/env node
/**
 * Parse every stylesheet the app ships.
 *
 * ── Why this exists ─────────────────────────────────────────────────────
 * A selector written as `.photo-*` is not valid CSS. Nothing failed locally —
 * `tsc` does not read CSS — and the build error only appeared inside Coolify,
 * after the push, which took the site down for the length of a deploy and left
 * the previous image serving.
 *
 * This is not a test suite and does not pretend to be one: it asks PostCSS, the
 * same parser the build uses, whether each file can be read. It catches the one
 * class of mistake that is invisible to every other check in this project.
 *
 *   node scripts/check-css.mjs
 */

import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

import postcss from 'postcss';

async function stylesheets(dir, found = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await stylesheets(full, found);
    else if (entry.name.endsWith('.css')) found.push(full);
  }
  return found;
}

const files = await stylesheets(process.cwd());
let failed = 0;

for (const file of files) {
  const css = await readFile(file, 'utf8');
  try {
    await postcss([]).process(css, { from: file });
  } catch (error) {
    failed += 1;
    const where = error.line ? `:${error.line}:${error.column}` : '';
    console.error(`\x1b[31mFAIL\x1b[0m ${file}${where}\n      ${error.reason ?? error.message}`);
  }
}

if (failed === 0) {
  console.log(`\x1b[32mALL ${files.length} STYLESHEETS PARSE\x1b[0m`);
} else {
  console.error(`\n${failed} stylesheet${failed === 1 ? '' : 's'} could not be parsed.`);
  process.exit(1);
}

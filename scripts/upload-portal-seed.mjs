#!/usr/bin/env node
/**
 * Upload the nine seed documents to Cloudflare R2 at the keys the seed script
 * expects.
 *
 * Run inside the deployed container, where R2_* is already set:
 *
 *   node --experimental-strip-types scripts/upload-portal-seed.mjs /tmp/portal-seed
 *
 * The source names are the original filenames from the trainer's pack. A missing
 * file is reported and skipped; the rest still upload.
 */

import { readFileSync, existsSync } from 'node:fs';
import { basename, join } from 'node:path';

import { signPutRequest } from '../lib/admin/sigv4.ts';

const sourceDir = process.argv[2] ?? '/tmp/portal-seed';

const MAP = [
  ['1_SIM Materials_wP.pdf', 'portal/files/docs/sim-materials-workbook.pdf', 'application/pdf'],
  ['4.0_SIM_Defect_TS_Proposal.pdf', 'portal/files/docs/sim-defect-ts-proposal.pdf', 'application/pdf'],
  ['1_SIM_Materials_Proposal.pdf', 'portal/files/docs/sim-materials-proposal.pdf', 'application/pdf'],
  ['3_SIM_PD_4D_Proposal.pdf', 'portal/files/docs/sim-pd-4d-proposal.pdf', 'application/pdf'],
  ['0_7 Module SIM_Professional_Training.pdf', 'portal/files/docs/sim-7-module-portfolio.pdf', 'application/pdf'],
  ['2_SIM_Fundamental_Proposal.pdf', 'portal/files/docs/sim-fundamental-proposal.pdf', 'application/pdf'],
  ['clamp force calculator v2026 Hafiedzzul.xlsx', 'portal/files/docs/clamp-force-calculator-v2026.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['SIM practical JST Okt26.xlsx', 'portal/files/docs/sim-practical-jst-oct26.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['SIM JST P1v2 010426.xlsx', 'portal/files/docs/sim-jst-p1v2.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
];

const env = (name) => (process.env[name] ?? '').trim();

const accountId = env('R2_ACCOUNT_ID');
const accessKeyId = env('R2_ACCESS_KEY_ID');
const secretAccessKey = env('R2_SECRET_ACCESS_KEY');
const bucket = env('R2_BUCKET');
const publicUrl = env('R2_PUBLIC_URL').replace(/\/+$/, '');

if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
  console.error('R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET and R2_PUBLIC_URL are required.');
  process.exit(1);
}

let uploaded = 0;
let skipped = 0;

for (const [file, key, contentType] of MAP) {
  const path = join(sourceDir, file);

  if (!existsSync(path)) {
    console.warn(`skip (missing): ${basename(file)}`);
    skipped += 1;
    continue;
  }

  const body = readFileSync(path);
  const { url, headers } = signPutRequest({
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    key,
    body,
    contentType,
  });

  const response = await fetch(url, {
    method: 'PUT',
    headers,
    body: new Uint8Array(body),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error(`FAILED ${file}: ${response.status} ${detail.slice(0, 200)}`);
    process.exitCode = 1;
    continue;
  }

  const check = await fetch(`${publicUrl}/${key}`, { method: 'HEAD' });
  console.log(`${check.ok ? 'ok  ' : 'warn'} ${key} (${Math.round(body.length / 1024)} KB)${check.ok ? '' : ` — public HEAD ${check.status}`}`);
  uploaded += 1;
}

console.log(`\nUploaded ${uploaded}, skipped ${skipped}.`);

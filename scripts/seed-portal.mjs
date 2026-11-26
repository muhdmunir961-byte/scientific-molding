#!/usr/bin/env node
/**
 * Seed the portal datastore.
 *
 * Idempotent: each record is inserted only when its slug or title is absent, so
 * running it after every deploy is safe and does not duplicate content.
 *
 * Usage (from the repository root, with the PORTAL_D1_* variables set):
 *
 *   node --experimental-strip-types scripts/seed-portal.mjs
 *
 * Document URLs point at the R2 keys written by `upload-portal-seed.mjs`. Upload
 * those files first, or publish the rows later from `/admin/portal/library`.
 */

import { SCHEMA_STATEMENTS } from '../lib/portal/schema.ts';

const API = 'https://api.cloudflare.com/client/v4';
const accountId = (process.env.PORTAL_D1_ACCOUNT_ID ?? '').trim();
const databaseId = (process.env.PORTAL_D1_DATABASE_ID ?? '').trim();
const token = (process.env.PORTAL_D1_TOKEN ?? '').trim();
const publicBase = (process.env.R2_PUBLIC_URL ?? '').trim().replace(/\/+$/, '');

if (!accountId || !databaseId || !token) {
  console.error('Set PORTAL_D1_ACCOUNT_ID, PORTAL_D1_DATABASE_ID and PORTAL_D1_TOKEN first.');
  process.exit(1);
}

async function d1(body) {
  const response = await fetch(`${API}/accounts/${accountId}/d1/database/${databaseId}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  if (!json.success) {
    throw new Error(JSON.stringify(json.errors));
  }
  return json.result;
}

async function rows(sql, params = []) {
  const result = await d1({ sql, params });
  return result[0]?.results ?? [];
}

function id(prefix) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
}

const now = new Date().toISOString();

/* ------------------------------------------------------------------ *
 * Documents
 * ------------------------------------------------------------------ */

const FILES = {
  fundamental: 'portal/files/docs/sim-fundamental-proposal.pdf',
  materialsProposal: 'portal/files/docs/sim-materials-proposal.pdf',
  materialsWorkbook: 'portal/files/docs/sim-materials-workbook.pdf',
  pd4d: 'portal/files/docs/sim-pd-4d-proposal.pdf',
  portfolio: 'portal/files/docs/sim-7-module-portfolio.pdf',
  defects: 'portal/files/docs/sim-defect-ts-proposal.pdf',
  clamp: 'portal/files/docs/clamp-force-calculator-v2026.xlsx',
  practical: 'portal/files/docs/sim-practical-jst-oct26.xlsx',
  p1v2: 'portal/files/docs/sim-jst-p1v2.xlsx',
};

const fileUrl = (key) => (publicBase ? `${publicBase}/${key}` : '');

const DOCUMENTS = [
  {
    kind: 'material', moduleSlug: 'm1-fundamental', title: 'M1 — Fundamental of Scientific Molding (module brief)',
    description: 'Two-day foundation: material, mould, machine and process, and the four plastic conditions.',
    fileUrl: fileUrl(FILES.fundamental), fileType: 'pdf', sort: 10,
  },
  {
    kind: 'material', moduleSlug: 'm2-processability', title: 'M2 — Processability of Thermoplastics (module brief)',
    description: 'How resin behaviour, moisture and material documents shape the process window.',
    fileUrl: fileUrl(FILES.materialsProposal), fileType: 'pdf', sort: 20,
  },
  {
    kind: 'material', moduleSlug: 'm2-processability', title: 'M2 — Materials workbook',
    description: 'Extended materials reference used during the two-day programme.',
    fileUrl: fileUrl(FILES.materialsWorkbook), fileType: 'pdf', sort: 21,
  },
  {
    kind: 'material', moduleSlug: 'm4-process-development', title: 'M4 — Process Development, 4-day (module brief)',
    description: 'Machine linearity, material rheology, cavity balance, gate freeze and approved documentation.',
    fileUrl: fileUrl(FILES.pd4d), fileType: 'pdf', sort: 40,
  },
  {
    kind: 'material', moduleSlug: '', title: '7-Module Professional Training Portfolio',
    description: 'The complete programme: seven modules, sixteen training days and the recommended pathway.',
    fileUrl: fileUrl(FILES.portfolio), fileType: 'pdf', sort: 1,
  },
  {
    kind: 'material', moduleSlug: 'm6-defects-troubleshooting', title: 'M6 — Defect Troubleshooting (module brief)',
    description: 'Defect identification, physical mechanism, production evidence and 4M cause ranking.',
    fileUrl: fileUrl(FILES.defects), fileType: 'pdf', sort: 60,
  },
  {
    kind: 'format', moduleSlug: 'm4-process-development', title: 'Clamp Force Calculator v2026 (Excel)',
    description: 'Projected-area and pressure methods, material factors, machine list and worked examples.',
    fileUrl: fileUrl(FILES.clamp), fileType: 'xlsx', sort: 41,
  },
  {
    kind: 'jobsheet', moduleSlug: 'm4-process-development', title: 'SIM Practical Job Sheet — JST (Oct 2026)',
    description: 'Practical workbook: module guide, demonstrations, machine spec, materials and temperature profile.',
    fileUrl: fileUrl(FILES.practical), fileType: 'xlsx', sort: 42,
  },
  {
    kind: 'jobsheet', moduleSlug: 'm5-parameter-setting', title: 'SIM JST P1 v2 — Parameter Template',
    description: 'Screw movement, task sheets and the parameter template used for structured setting.',
    fileUrl: fileUrl(FILES.p1v2), fileType: 'xlsx', sort: 51,
  },
];

/* ------------------------------------------------------------------ *
 * Quizzes — one per module
 * ------------------------------------------------------------------ */

const QUIZZES = [
  {
    slug: 'm1-fundamental-quiz',
    moduleSlug: 'm1-fundamental',
    title: 'M1 — Foundation check',
    description: 'Five questions on the moulding system and the four plastic conditions.',
    passScore: 70,
    questions: [
      {
        prompt: 'Which four conditions describe what the plastic actually experiences?',
        options: ['Temperature, flow, pressure, cooling', 'Clamp, eject, open, close', 'Resin, colour, additive, lot', 'Barrel, screw, nozzle, mould'],
        answerIndex: 0,
        explanation: 'The programme is built on temperature, flow, pressure and cooling. Machine settings are inputs that try to produce those conditions.',
      },
      {
        prompt: 'A part shows a short shot. At that moment, what is the short shot?',
        options: ['A verified root cause', 'A symptom that still needs a mechanism and cause', 'A machine fault', 'Proof that injection pressure is too low'],
        answerIndex: 1,
        explanation: 'A defect is a symptom. The next step is to explain the mechanism and rank possible Machine, Mould, Material and Method causes.',
      },
      {
        prompt: 'Which of these is a process output rather than a setpoint?',
        options: ['Injection speed setting', 'Barrel zone temperature setting', 'Actual fill time', 'Packing pressure setting'],
        answerIndex: 2,
        explanation: 'Fill time is measured from the process. Speed and pressure are inputs the machine was told to deliver.',
      },
      {
        prompt: 'Material + mould + machine + process together describe…',
        options: ['The four plastic conditions', 'The complete moulding system', 'The 4M defect framework', 'The quality control plan'],
        answerIndex: 1,
        explanation: 'The foundation module connects all four, which is why a single setting change cannot be understood in isolation.',
      },
      {
        prompt: 'A part looks wrong at start-up. What is the best first action?',
        options: ['Change packing pressure', 'Copy settings from the last job', 'Observe and record evidence before changing anything', 'Increase cooling time'],
        answerIndex: 2,
        explanation: 'Evidence first. A change made before the condition is understood removes the information needed to find the cause.',
      },
    ],
  },
  {
    slug: 'm2-processability-quiz',
    moduleSlug: 'm2-processability',
    title: 'M2 — Material behaviour check',
    description: 'Five questions on polymers, moisture and material documents.',
    passScore: 70,
    questions: [
      {
        prompt: 'Why does a hygroscopic resin need controlled drying?',
        options: ['To improve colour only', 'Because absorbed moisture can cause splay, degradation and property loss', 'To reduce clamp force', 'Because it lowers melt temperature'],
        answerIndex: 1,
        explanation: 'Moisture carried into the barrel flashes into gas and can hydrolyse the polymer, which shows as splay, bubbles or brittleness.',
      },
      {
        prompt: 'What is a TDS mainly used for?',
        options: ['To record production output', 'To describe material identity and recommended processing ranges', 'To prove a lot conforms to quality', 'To calculate clamp force'],
        answerIndex: 1,
        explanation: 'The technical data sheet describes the grade and its recommended window. The COA is the lot-specific conformity document.',
      },
      {
        prompt: 'Two grades of the same polymer can require different process windows because…',
        options: ['They have different molecular weight and additive packages', 'They always have different colours', 'They are packed differently', 'The machine is different'],
        answerIndex: 0,
        explanation: 'Molecular weight and additives change viscosity, thermal sensitivity and shrinkage — so copied settings are unsafe across grades.',
      },
      {
        prompt: 'The drying profile should be set from…',
        options: ['The operator’s habit', 'The supplier’s recommendation and the resin’s moisture sensitivity', 'The previous job’s sheet', 'The shortest available time'],
        answerIndex: 1,
        explanation: 'Drying time and temperature are material properties. Habit or convenience can under-dry or over-dry the resin.',
      },
      {
        prompt: 'Lot-to-lot variation is investigated by…',
        options: ['Changing several settings at once', 'Comparing COA and lot data with the process evidence', 'Increasing injection speed', 'Ignoring it if parts pass'],
        answerIndex: 1,
        explanation: 'The COA and lot information are the evidence that separates a material change from a machine or mould change.',
      },
    ],
  },
  {
    slug: 'm3-fundamental-pd-quiz',
    moduleSlug: 'm3-fundamental-pd',
    title: 'M3 — Structured development check',
    description: 'Five questions on process phases, inputs versus outputs and repeatability.',
    passScore: 70,
    questions: [
      {
        prompt: 'Why separate process inputs from process outputs?',
        options: ['To fill the log sheet', 'To know what the machine was told versus what the plastic actually did', 'To reduce cycle time', 'To avoid using the mould'],
        answerIndex: 1,
        explanation: 'Inputs are intentions; outputs are evidence. Development needs the second to judge the first.',
      },
      {
        prompt: 'Which is a process output?',
        options: ['Hold pressure', 'Melt temperature setpoint', 'Cushion at the end of the shot', 'Cooling time setting'],
        answerIndex: 2,
        explanation: 'Cushion is measured during the cycle. The others are setpoints.',
      },
      {
        prompt: 'Repeatability means…',
        options: ['The process ran once without alarms', 'The same conditions produce the same result run after run', 'The part passed inspection today', 'The machine is new'],
        answerIndex: 1,
        explanation: 'Repeatability is a property of the process over runs, not of a single successful cycle.',
      },
      {
        prompt: 'Which sequence matches the process phases?',
        options: ['Packing → filling → cooling', 'Filling → packing → cooling', 'Cooling → filling → packing', 'Filling → cooling → packing'],
        answerIndex: 1,
        explanation: 'The cavity fills, packing compensates shrinkage, then cooling solidifies the part. Plasticising prepares the next shot alongside these.',
      },
      {
        prompt: 'Why document a development trial?',
        options: ['For the customer only', 'So another engineer can reproduce the conditions and follow the reasoning', 'To increase paperwork', 'Because the machine requires it'],
        answerIndex: 1,
        explanation: 'Documentation is the transfer medium. Numbers without rationale cannot be reproduced safely.',
      },
    ],
  },
  {
    slug: 'm4-process-development-quiz',
    moduleSlug: 'm4-process-development',
    title: 'M4 — Process evidence check',
    description: 'Five questions on cavity balance, machine delivery, gate freeze and approved conditions.',
    passScore: 70,
    questions: [
      {
        prompt: 'A cavity-balance study shows one cavity consistently filling last. What does that indicate?',
        options: ['A machine fault for certain', 'A flow imbalance that needs investigation across runner, gate and cooling', 'The part is too small', 'Material is over-dried'],
        answerIndex: 1,
        explanation: 'An imbalanced fill is evidence of unequal flow resistance or cooling, not an automatic machine fault.',
      },
      {
        prompt: 'A machine linearity check compares…',
        options: ['Commanded speed against actual speed across the stroke', 'Barrel zones against each other', 'Two different moulds', 'Part weight against colour'],
        answerIndex: 0,
        explanation: 'Linearity asks whether the machine delivers what it is told across the range used, which affects every velocity-controlled decision.',
      },
      {
        prompt: 'Gate-freeze evidence usually comes from…',
        options: ['Colour measurement', 'Part weight stabilising as hold time increases', 'Clamp tonnage', 'Screw diameter'],
        answerIndex: 1,
        explanation: 'Once the gate seals, more hold time adds no material, so weight stops rising. That plateau is the evidence.',
      },
      {
        prompt: 'Cushion is useful because it shows…',
        options: ['Whether the shot was delivered consistently', 'The colour of the part', 'The mould temperature', 'The drying time'],
        answerIndex: 0,
        explanation: 'A stable cushion is evidence that each shot had material available to pack consistently.',
      },
      {
        prompt: 'When is a process "approved"?',
        options: ['When the first part looks acceptable', 'When the conditions are repeatable, verified by evidence and documented', 'When the shift ends', 'When the machine is at maximum speed'],
        answerIndex: 1,
        explanation: 'Approval rests on repeatable evidence and a documented window that another engineer can run.',
      },
    ],
  },
  {
    slug: 'm5-parameter-setting-quiz',
    moduleSlug: 'm5-parameter-setting',
    title: 'M5 — Parameter setting check',
    description: 'Five questions on parameter logic, controlled change and recorded rationale.',
    passScore: 70,
    questions: [
      {
        prompt: 'What is the correct way to make a process change?',
        options: ['Change several parameters until parts pass', 'Change one thing with a stated intent, record the response', 'Copy the last job’s sheet', 'Wait for the next shift'],
        answerIndex: 1,
        explanation: 'One change at a time with a recorded response is the only way to know which action had an effect.',
      },
      {
        prompt: 'Packing pressure primarily…',
        options: ['Fills the cavity', 'Compensates shrinkage while the gate is open', 'Cools the mould', 'Dries the resin'],
        answerIndex: 1,
        explanation: 'Packing adds material during solidification to compensate volumetric shrinkage.',
      },
      {
        prompt: 'Why is changing several parameters at once a problem?',
        options: ['It is slower', 'The team cannot attribute the result to any single action', 'It damages the machine', 'It voids the warranty'],
        answerIndex: 1,
        explanation: 'Without attribution, the change cannot be learned from or repeated deliberately.',
      },
      {
        prompt: 'Why are settings copied from a similar job risky?',
        options: ['They are always wrong', 'The material grade, mould, machine and conditions differ', 'They take too long to enter', 'They are not metric'],
        answerIndex: 1,
        explanation: 'A similar-looking part is not a similar process. The decision must come from this material, mould and machine.',
      },
      {
        prompt: 'Why record the rationale, not only the numbers?',
        options: ['To fill the log', 'So the next engineer can follow and defend the decision', 'To satisfy the machine', 'To reduce cycle time'],
        answerIndex: 1,
        explanation: 'A number without its reason cannot be reviewed, challenged or safely changed later.',
      },
    ],
  },
  {
    slug: 'm6-defects-troubleshooting-quiz',
    moduleSlug: 'm6-defects-troubleshooting',
    title: 'M6 — Defect investigation check',
    description: 'Five questions on mechanisms, evidence and the 4M framework.',
    passScore: 70,
    questions: [
      {
        prompt: 'What is the physical mechanism behind a short shot?',
        options: ['Material solidifies before the cavity is completely filled', 'Too much material in the shot', 'The mould is too cold to open', 'The ejector is too fast'],
        answerIndex: 0,
        explanation: 'Flow stops before the cavity is full, usually because pressure is lost or the melt freezes early — the cause may sit in any of the 4M.',
      },
      {
        prompt: 'Which 4M category does insufficient clamp force belong to?',
        options: ['Material', 'Machine', 'Method', 'Mould'],
        answerIndex: 1,
        explanation: 'Clamp force is delivered by the machine. The mould condition may also contribute, which is why hypotheses are ranked against evidence.',
      },
      {
        prompt: 'The same defect returns after a temporary setting adjustment. That tells you…',
        options: ['The adjustment worked', 'The condition that caused it was never removed', 'The material is faulty', 'The machine is worn out'],
        answerIndex: 1,
        explanation: 'Hiding the symptom does not change the mechanism. The investigation must continue to the underlying condition.',
      },
      {
        prompt: 'What is the first step in a structured investigation?',
        options: ['Change packing pressure', 'Identify the defect correctly and confirm it', 'Replace the mould', 'Call the material supplier'],
        answerIndex: 1,
        explanation: 'Similar-looking defects have different mechanisms. Confirming which defect it is decides the investigation path.',
      },
      {
        prompt: 'Splay and burn marks differ mainly because…',
        options: ['Splay comes from moisture or volatiles; burn marks from trapped gas or overheating', 'They are the same defect', 'Splay only happens in cold moulds', 'Burn marks only happen with PP'],
        answerIndex: 0,
        explanation: 'The mechanisms differ, so the evidence and the corrective action differ. Treating them as one defect leads to the wrong fix.',
      },
    ],
  },
  {
    slug: 'm7-process-portability-quiz',
    moduleSlug: 'm7-process-portability',
    title: 'M7 — Process portability check',
    description: 'Five questions on transfer, standardisation and verification.',
    passScore: 70,
    questions: [
      {
        prompt: 'A portable process is one that…',
        options: ['Runs on one machine only', 'Can be transferred with its evidence and reproduced within an approved window', 'Uses the highest possible pressure', 'Was set by the most senior engineer'],
        answerIndex: 1,
        explanation: 'Portability is about reproducing the validated conditions, not copying numbers onto a different machine.',
      },
      {
        prompt: 'Which document matters most when transferring a process?',
        options: ['The shift rota', 'The approved process sheet with conditions, window and evidence', 'The machine manual', 'The purchase order'],
        answerIndex: 1,
        explanation: 'The receiving team needs the approved conditions and the reasoning that established them.',
      },
      {
        prompt: 'How do you verify a transferred process?',
        options: ['Run it and hope', 'Compare the transferred result against the approved baseline evidence', 'Change all settings to match', 'Ask the operator'],
        answerIndex: 1,
        explanation: 'Verification is a comparison against the baseline: fill, part weight, cavity balance and other recorded evidence.',
      },
      {
        prompt: 'A receiving machine cannot reproduce one condition exactly. What is the right response?',
        options: ['Force the original number anyway', 'Adjust within the approved window and document the deviation', 'Ignore the difference', 'Reject the whole transfer'],
        answerIndex: 1,
        explanation: 'The approved window exists so a machine difference can be accommodated with evidence and a recorded decision.',
      },
      {
        prompt: 'Process documentation should include…',
        options: ['Only the setpoints', 'Setpoints, the approved window, evidence and the rationale', 'The operator’s name only', 'The shift start time'],
        answerIndex: 1,
        explanation: 'Without the window and the evidence, the next site cannot tell an acceptable adjustment from a drift out of control.',
      },
    ],
  },
];

/* ------------------------------------------------------------------ *
 * Run
 * ------------------------------------------------------------------ */

console.log('Applying schema…');
await d1({ batch: SCHEMA_STATEMENTS.map((sql) => ({ sql, params: [] })) });

console.log('Seeding documents…');
let documentsAdded = 0;
for (const doc of DOCUMENTS) {
  const existing = await rows('SELECT id FROM portal_documents WHERE title = ?', [doc.title]);
  if (existing.length) continue;

  await d1({
    sql: `INSERT INTO portal_documents
            (id, kind, module_slug, title, description, file_url, file_type, version, published, sort, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, '1.0', 1, ?, ?)`,
    params: [
      id('doc'), doc.kind, doc.moduleSlug, doc.title, doc.description,
      doc.fileUrl, doc.fileType, doc.sort, now,
    ],
  });
  documentsAdded += 1;
}

console.log('Seeding quizzes…');
let quizzesAdded = 0;
for (const quiz of QUIZZES) {
  const existing = await rows('SELECT id FROM portal_quizzes WHERE slug = ?', [quiz.slug]);
  if (existing.length) continue;

  const quizId = id('quiz');
  await d1({
    sql: `INSERT INTO portal_quizzes
            (id, slug, module_slug, title, description, pass_score, published, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    params: [quizId, quiz.slug, quiz.moduleSlug, quiz.title, quiz.description, quiz.passScore, now],
  });

  for (const [index, question] of quiz.questions.entries()) {
    await d1({
      sql: `INSERT INTO portal_questions
              (id, quiz_id, prompt, options_json, answer_index, explanation, sort)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      params: [
        id('q'), quizId, question.prompt, JSON.stringify(question.options),
        question.answerIndex, question.explanation, index,
      ],
    });
  }
  quizzesAdded += 1;
}

console.log(`Done. ${documentsAdded} documents and ${quizzesAdded} quizzes added.`);
if (!publicBase) {
  console.log('R2_PUBLIC_URL was not set, so seeded document rows have no file URL yet.');
}

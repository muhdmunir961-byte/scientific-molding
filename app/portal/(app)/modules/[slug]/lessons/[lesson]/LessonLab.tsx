'use client';

/**
 * One lab: four tabs, one route.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  THE PATH THIS IMPLEMENTS
 *
 *  1. Basics & SOP   — read the idea, then run the procedure step by step,
 *                      confirming each one as you go.
 *  2. Simulator      — type your readings, get the study's answer and verdict.
 *  3. Exercises      — the questions, and the module knowledge check.
 *  4. Jobsheet       — the A4 record of the practical, printable.
 *
 *  ── Why four tabs and not one long page ─────────────────────────────────
 *  They are done in different places and at different times. Basics is read at
 *  a desk; the SOP is followed at the machine; the simulator is used after the
 *  readings are taken; the jobsheet is filled in at the end and printed for a
 *  signature. A single page would put the printable form under the procedure
 *  and invite printing it blank.
 *
 *  ── What is stored, and where ──────────────────────────────────────────
 *  SOP confirmations go to the datastore, per member, so the progress line
 *  survives a different phone. The simulator's readings and the jobsheet fields
 *  stay on the device in `localStorage`: they are working numbers and a printed
 *  record, not something the trainer needs in a database, and keeping them local
 *  means a member can type a customer's part weight without it being stored on
 *  a server.
 *
 *  ── Each tab is an address ─────────────────────────────────────────────
 *  `?tab=simulator`, `?tab=jobsheet`. A tab held only in component state
 *  cannot be linked to, so a trainer could not send a member straight to the
 *  simulator, and the back button left the lab instead of the previous tab.
 *  The parameter is a presentation detail, not a second route: every tab is
 *  still the same server-rendered lesson, and an unknown or unavailable value
 *  falls back to the first tab.
 * ════════════════════════════════════════════════════════════════════════
 */

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { Lesson } from '@/lib/portal/curriculum';
import type { Study } from '@/lib/portal/m1-studies';
import { simulatorFor, type SimSpec } from '@/lib/portal/m1-simulators';
import PhotoAttachments, {
  cropStyle,
  type SheetPhoto,
} from '@/app/portal/(app)/tools/clamp-force/PhotoAttachments';
import type { Verdict } from '@/lib/portal/m1-calc';

type Tab = 'basics' | 'simulator' | 'exercises' | 'jobsheet';

/**
 * The tabs, without their numbers.
 *
 * The numbers are applied after the unavailable ones are dropped, so a lesson
 * that is reading only shows "1. Basics & SOP" and "2. Exercises & Quiz"
 * instead of "1" followed by "4" — a numbering with holes in it reads as
 * something broken or something hidden.
 */
const TABS: { id: Tab; label: string }[] = [
  { id: 'basics', label: 'Basics & SOP' },
  { id: 'simulator', label: 'Simulator' },
  { id: 'exercises', label: 'Exercises & Quiz' },
  { id: 'jobsheet', label: 'Jobsheet' },
];

/** Where the device keeps working numbers. One key per lesson. */
const storageKey = (lessonSlug: string, part: string) => `smts.lab.${lessonSlug}.${part}`;

function readStore<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* A full or blocked localStorage must not break the lab. */
  }
}

/**
 * A value the device keeps.
 *
 * Read in an effect, never in the initial state. Reading localStorage while
 * rendering means the browser's first render can disagree with the HTML the
 * server sent — the server has no device, so it rendered an empty form and the
 * client immediately rendered a full one. That is a hydration mismatch, and now
 * that a tab survives a reload through the URL it happens on every reload of the
 * simulator or the jobsheet, not only when a tab is clicked.
 *
 * `ready` exists so the first, empty value is never written back over what is
 * already stored.
 */
function useDeviceStore(key: string) {
  const [value, setValue] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setValue(readStore<Record<string, string>>(key, {}));
    setReady(true);
  }, [key]);

  useEffect(() => {
    if (ready) writeStore(key, value);
  }, [key, ready, value]);

  return [value, setValue, ready] as const;
}

export default function LessonLab({
  lesson,
  moduleSlug,
  moduleCode,
  moduleTitle,
  labCode,
  position,
  backHref,
  quizHref,
  confirmedSteps,
  video,
  children,
}: {
  lesson: Lesson;
  moduleSlug: string;
  /** `M1` — the module's short code, shown in the bar. */
  moduleCode: string;
  moduleTitle: string;
  /** `M1·L05` — the lesson's own code, so a trainer can name one lesson. */
  labCode: string;
  position: { index: number; total: number; label: 'Task' | 'Lesson' };
  backHref: string;
  quizHref: string | null;
  /** SOP steps this member has already confirmed, by index. */
  confirmedSteps: number[];
  /**
   * The lesson video, rendered on the server and shown at the top of the basics
   * panel. Passed in rather than built here because the framing (shape, focus,
   * trim) is decided by the trainer in the admin panel and belongs to the page
   * that reads it.
   */
  video?: React.ReactNode;
  /**
   * The study reference card, rendered on the server and shown in the basics
   * tab. Passed as children rather than rebuilt here so the study record is
   * read in one place — the page — and the lab stays a presentation shell.
   */
  children?: React.ReactNode;
}) {
  const study: Study | null = lesson.studies[0] ?? null;
  const sim = useMemo(() => (study ? simulatorFor(study.slug) : null), [study]);

  /* ---- SOP confirmations (server-backed) ----------------------------- */
  const [confirmed, setConfirmed] = useState<Set<number>>(() => new Set(confirmedSteps));
  const [savingStep, setSavingStep] = useState<number | null>(null);
  const [activeStep, setActiveStep] = useState(0);

  const confirmStep = useCallback(
    async (index: number) => {
      setSavingStep(index);
      try {
        const response = await fetch('/api/portal/progress/step', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ moduleSlug, lessonSlug: lesson.slug, step: index }),
        });
        if (response.ok) {
          setConfirmed((current) => new Set([...current, index]));
        }
      } finally {
        setSavingStep(null);
      }
    },
    [lesson.slug, moduleSlug],
  );

  /* ---- simulator readings (device) ----------------------------------- */
  const [values, setValues] = useDeviceStore(storageKey(lesson.slug, 'sim'));

  const result = sim ? sim.compute(values) : null;

  /* ---- jobsheet fields (device) -------------------------------------- */
  const [sheet, setSheet] = useDeviceStore(storageKey(lesson.slug, 'sheet'));

  /*
   * Photo evidence.
   *
   * Kept in localStorage beside the sheet, for the same reason the sheet is:
   * a photo of a customer's mould is not something the portal should hold
   * unless the member sends it. When they do send it, the photos go with the
   * submission and the trainer gets the proof, not just the numbers.
   */
  const [photos, setPhotos] = useState<SheetPhoto[]>([]);
  const [photosReady, setPhotosReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey(lesson.slug, 'photos'));
      setPhotos(raw ? (JSON.parse(raw) as SheetPhoto[]) : []);
    } catch {
      setPhotos([]);
    }
    setPhotosReady(true);
  }, [lesson.slug]);

  useEffect(() => {
    if (!photosReady) return;
    try {
      window.localStorage.setItem(storageKey(lesson.slug, 'photos'), JSON.stringify(photos));
    } catch {
      /* Full or blocked storage must not break the sheet. */
    }
  }, [lesson.slug, photos, photosReady]);

  const patchSheet = (id: string, value: string) => setSheet((current) => ({ ...current, [id]: value }));

  const steps = study?.steps ?? [];
  const progress = steps.length > 0 ? Math.round((confirmed.size / steps.length) * 100) : 0;

  /*
   * A lesson with no study has no procedure, no simulator and no jobsheet —
   * showing three empty tabs would be a promise it cannot keep, so they are
   * dropped rather than disabled.
   */
  const available = TABS.filter((entry) => {
    if (!study) return entry.id === 'basics' || entry.id === 'exercises';
    if (entry.id === 'simulator' && !sim) return false;
    return true;
  });

  /* The head of a panel says which tab it belongs to, and the number has to be
     the one printed on the tab — not the index in TABS, which has holes once an
     unavailable tab is dropped. */
  const stepOf = (id: Tab) => available.findIndex((entry) => entry.id === id) + 1;

  /*
   * The open tab lives in the URL, so it can be linked to.
   *
   * Without this, a tab is component state: a trainer cannot send a member a
   * link that opens the simulator, and the browser's back button leaves the lab
   * instead of returning to the previous tab. `?tab=simulator` makes each tab an
   * address, the way the virtual-lab pages do it, without adding a route.
   */
  const searchParams = useSearchParams();
  const requested = searchParams.get('tab');
  /*
   * `?tab=sop` was a tab until the procedure moved under the reading. A link
   * sent last week must still land on the procedure, not on the top of the
   * panel, so the old value opens basics and scrolls to the rail.
   */
  const legacySop = requested === 'sop';
  const initialTab: Tab = TABS.some((entry) => entry.id === requested) ? (requested as Tab) : 'basics';
  const [tab, setTab] = useState<Tab>(initialTab);

  useEffect(() => {
    if (!legacySop) return;
    const timer = window.setTimeout(() => {
      document.querySelector('.lab-sop')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [legacySop]);

  /*
   * A link can ask for a tab this lesson does not have — `?tab=simulator` on a
   * reading-only lesson, or a stale link after a study is renamed. Fall back to
   * the first tab rather than rendering a panel that will never open.
   */
  useEffect(() => {
    if (!available.some((entry) => entry.id === tab)) setTab(available[0]!.id);
  }, [available, tab]);

  /*
   * Keep the address in step with the tab so a copied URL opens what the sender
   * was looking at. `replace` rather than `push`: five tab clicks should not
   * leave five history entries between the member and the module list.
   */
  const openTab = (next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === 'basics') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url.toString());
  };

  return (
    <div className="vlab">
      {/*
        The bar carries what the page used to put above the lab: which module,
        which lesson, and the tabs. It is one row on a wide screen and two on a
        phone, because a member on the shop floor needs to know where they are
        and what they can open without scrolling back up.
      */}
      <header className="vlab-bar">
        <div className="vlab-bar-inner">
          <Link className="vlab-back" href={backHref} aria-label={`Back to ${moduleCode} overview`}>
            ← <span>{moduleCode}</span>
          </Link>

          <div className="vlab-title">
            <div className="vlab-title-line">
              <h1>{lesson.title}</h1>
              <span className="vlab-code" title="Lab code">{labCode}</span>
            </div>
            <p>
              {position.label} {position.index} of {position.total} · {lesson.minutes} min ·{' '}
              {moduleTitle} · {lesson.type}
            </p>
          </div>

          <nav className="vlab-tabs" role="tablist" aria-label="Lab sections">
            {available.map((entry, position) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                id={`lab-tab-${entry.id}`}
                aria-selected={tab === entry.id}
                aria-controls={`lab-panel-${entry.id}`}
                data-active={tab === entry.id}
                onClick={() => openTab(entry.id)}
              >
                {position + 1}. {entry.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* ============================================================ basics */}
      {tab === 'basics' && (
        <section className="lab-panel" role="tabpanel" id="lab-panel-basics" aria-labelledby="lab-tab-basics">
          <div className="lab-two" data-with-aside={study ? 'true' : 'false'}>
            <div className="lab-col">
              <LabHead
                step={stepOf('basics')}
                kicker="Reading"
                title={study ? 'The idea, before the machine' : 'The idea, in order'}
                lead={
                  study
                    ? `What ${study.title.toLowerCase()} measures, where it sits in the sequence, and what it proves.`
                    : 'The four parts of this module, and why the order is the order.'
                }
              />

              {video && <div className="lab-video">{video}</div>}

              {lesson.sections.map((section) => (
                <div className="lab-basics" key={section.heading}>
                  <h2>{section.heading}</h2>
                  {section.body.split('\n\n').map((paragraph) => (
                    <p key={paragraph.slice(0, 40)}>{paragraph}</p>
                  ))}
                </div>
              ))}
            </div>

            {study && (
              /*
                The study in brief, beside the reading.
                
                The reference lab puts the machine's specification next to the
                explanation, so the reader can check the reading against the
                equipment without leaving the page. The equivalent here is the
                workbook record: which tab it came from, what it measures, what
                it needs, and what it proves.
              */
              <aside className="lab-aside" aria-label={`${study.title} in brief`}>
                <p className="lab-aside-kicker">The study in brief</p>
                <dl className="lab-spec">
                  <div>
                    <dt>Workbook tab</dt>
                    <dd>{study.tab}</dd>
                  </div>
                  <div>
                    <dt>Stage</dt>
                    <dd>{study.group === 'validation' ? 'Machine validation' : 'Process development'}</dd>
                  </div>
                  <div>
                    <dt>{study.target.includes('Recorded') ? 'Recorded reading' : 'Pass criterion'}</dt>
                    <dd data-tone="target">{study.target}</dd>
                  </div>
                  <div>
                    <dt>Measures</dt>
                    <dd>{study.produces}</dd>
                  </div>
                  <div>
                    <dt>Before it counts</dt>
                    <dd>{study.prerequisite}</dd>
                  </div>
                  <div>
                    <dt>Equipment</dt>
                    <dd>
                      <ul className="lab-spec-list">
                        {study.equipment.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                </dl>
              </aside>
            )}
          </div>

          {/*
            The procedure, under the reading, in the same tab.

            The reference lab keeps them together and calls the tab "Basics &
            SOP": the reading explains the study, the procedure is how you run
            it, and splitting them across two tabs made the member choose which
            of the two things they were doing before they had read either.
          */}
          {study && (
            <section className="lab-sop" aria-label="Procedure">
              <div className="sop-head">
                <div>
                  <p className="lab-aside-kicker">Brief SOP</p>
                  <h2>{study.title}</h2>
                  <p className="sop-head-lead">
                    Confirm each step before moving on. Also follow the machine manual and your
                    trainer&rsquo;s instructions in the lab.
                  </p>
                </div>
                <span className="sop-progress-chip" aria-label="SOP progress">
                  SOP progress <strong>{confirmed.size}</strong> / {steps.length}
                </span>
              </div>

              <div className="sop">
                <ol className="sop-list">
                  {steps.map((step, index) => {
                    const done = confirmed.has(index);
                    /*
                     * The rail shows a short title and the instruction beneath it.
                     *
                     * One line of truncated text was unreadable as a list: every
                     * row began with the same words ("Set up the machine…"), so the
                     * only way to tell them apart was to read all of them. The first
                     * clause is the title; the rest is the summary.
                     */
                    /*
                     * Title and summary.
                     *
                     * The split is at the first full stop that is followed by more
                     * text, so "Set up the machine to run a standard DECOUPLED
                     * MOLDING® II process." becomes a title and no summary, while a
                     * two-sentence instruction keeps its second sentence as the
                     * summary. A step with no full stop at all is its own title —
                     * which is what the previous rule got wrong, printing "Step 1"
                     * as the heading over the real instruction.
                     */
                    const split = step.match(/^(.{3,60}?\.)\s+(.+)$/);
                    const title = (split?.[1] ?? step).replace(/\.$/, '');
                    const rest = split?.[2] ?? '';
                    return (
                      <li key={step.slice(0, 40)}>
                        <button
                          type="button"
                          data-active={activeStep === index}
                          data-done={done}
                          onClick={() => setActiveStep(index)}
                          aria-current={activeStep === index}
                        >
                          <span className="sop-num">{done ? '✓' : index + 1}</span>
                          <span className="sop-text">
                            <strong>{title}</strong>
                            {rest && <em>{rest}</em>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>

                <div className="sop-detail">
                  <div className="sop-detail-head">
                    <span className="sop-eyebrow">
                      Step {activeStep + 1} / {steps.length}
                    </span>
                    <span className="sop-state" data-done={confirmed.has(activeStep)}>
                      {confirmed.has(activeStep) ? 'Confirmed' : 'Awaiting confirmation'}
                    </span>
                  </div>

                  <h3 className="sop-step-title">
                    {(steps[activeStep]?.match(/^(.{3,60}?\.)\s/)?.[1] ??
                      steps[activeStep] ??
                      `Step ${activeStep + 1}`
                    ).replace(/\.$/, '')}
                  </h3>

                  {/* When the instruction is a single sentence the title above is
                      already the whole of it, and printing it twice reads as a
                      rendering fault rather than as emphasis. */}
                  {steps[activeStep] &&
                    steps[activeStep].replace(/\.$/, '') !==
                      (steps[activeStep].match(/^(.{3,60}?\.)\s/)?.[1] ?? steps[activeStep]).replace(/\.$/, '') && (
                      <p className="sop-body">{steps[activeStep]}</p>
                    )}

                  {study.target && (
                    <div className="sop-note" data-tone="target">
                      <span>Technical note · pass criterion</span>
                      <p>{study.target}</p>
                    </div>
                  )}

                  {study.prerequisite && (
                    <div className="sop-note">
                      <span>Before this step counts</span>
                      <p>{study.prerequisite}</p>
                    </div>
                  )}

                  <div className="sop-check">
                    <span>Check</span>
                    <p>
                      {confirmed.has(activeStep)
                        ? 'This step is confirmed and saved to your profile.'
                        : 'Confirm this step when it is true on the machine, not when you have read it.'}
                    </p>
                  </div>

                  <div className="sop-actions">
                    <button
                      type="button"
                      className="portal-button"
                      disabled={confirmed.has(activeStep) || savingStep === activeStep}
                      onClick={() => void confirmStep(activeStep)}
                    >
                      {confirmed.has(activeStep) ? 'Step confirmed' : savingStep === activeStep ? 'Saving…' : 'Confirm this step'}
                    </button>
                    <button
                      type="button"
                      className="sop-nav"
                      disabled={activeStep === 0}
                      onClick={() => setActiveStep((i) => Math.max(0, i - 1))}
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      className="sop-nav"
                      disabled={activeStep >= steps.length - 1}
                      onClick={() => setActiveStep((i) => Math.min(steps.length - 1, i + 1))}
                    >
                      Next →
                    </button>
                    <span className="sop-meter" aria-hidden="true">
                      <i style={{ width: `${progress}%` }} />
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {children}

          <div className="lab-keys">
            <h2>What to remember</h2>
            <ul>
              {lesson.keyPoints.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>

          {study && (
            <p className="lab-next">
              <button type="button" className="portal-button" onClick={() => setTab('simulator')}>
                Enter your readings in the simulator →
              </button>
              <span>The procedure above is confirmed step by step and saved to your profile.</span>
            </p>
          )}
        </section>
      )}

      {/* ========================================================= simulator */}
      {tab === 'simulator' && study && sim && (
        <section className="lab-panel" role="tabpanel" id="lab-panel-simulator" aria-labelledby="lab-tab-simulator">
          <LabHead
            step={stepOf('simulator')}
            kicker="Simulator"
            title="Enter the readings you took"
            lead="Results update as you type. Nothing here leaves this device."
          />

          <Simulator spec={sim} values={values} onChange={(id, value) => setValues((c) => ({ ...c, [id]: value }))} result={result} />
        </section>
      )}

      {/* ========================================================= exercises */}
      {tab === 'exercises' && (
        <section className="lab-panel" role="tabpanel" id="lab-panel-exercises" aria-labelledby="lab-tab-exercises">
          <LabHead
            step={stepOf('exercises')}
            kicker="Practice"
            title={lesson.task.title}
            lead={lesson.task.detail}
          />

          {quizHref && (
            <div className="lab-quiz">
              <h2>Knowledge check</h2>
              <p>
                {moduleSlug === 'm1-fundamental'
                  ? 'Eighteen questions across the whole module, from the workbook’s own targets and procedures.'
                  : 'The module’s knowledge check, marked on the server.'}
              </p>
              <a className="portal-button" href={quizHref}>
                Open the knowledge check →
              </a>
            </div>
          )}

          {lesson.studies.length > 0 && (
            <div className="lab-quiz">
              <h2>Explain the study</h2>
              <ul className="lab-explain">
                <li>What does this study measure, in one sentence?</li>
                <li>What must be true before the reading means anything?</li>
                <li>What decision does the result drive?</li>
                <li>What would a pass look like on your machine, in numbers?</li>
              </ul>
              <p className="portal-small portal-muted">
                Answer these in the jobsheet conclusion — they are what the trainer reads.
              </p>
            </div>
          )}
        </section>
      )}

      {/* ========================================================== jobsheet */}
      {tab === 'jobsheet' && study && (
        /*
         * No LabHead on this panel: the jobsheet is already a titled document,
         * and a second heading stacked above it would print twice.
         */
        <section className="lab-panel" role="tabpanel" id="lab-panel-jobsheet" aria-labelledby="lab-tab-jobsheet">
          <Jobsheet
            lesson={lesson}
            moduleSlug={moduleSlug}
            study={study}
            sheet={sheet}
            onChange={patchSheet}
            result={result}
            photos={photos}
            onPhotos={(next) => setPhotos([...next])}
            hasReadings={Object.values(values).some((value) => value.trim() !== '')}
            steps={steps}
            confirmed={confirmed}
          />
        </section>
      )}
    </div>
  );
}

/* ============================================================= simulator */

/**
 * The head of a panel.
 *
 * Before this, each tab began with whatever it happened to contain first — an
 * <h2>, a numbered list, a grid of inputs — so the five sections had no common
 * shape and read as a pile rather than as a sequence. One header per panel, same
 * three lines every time: which tab, what you do here, and the one sentence that
 * tells you what to expect.
 */
function LabHead({
  step,
  kicker,
  title,
  lead,
}: {
  step: number;
  kicker: string;
  title: string;
  lead: string;
}) {
  return (
    <header className="lab-head">
      <p className="lab-head-kicker">
        <span aria-hidden="true">{step}</span>
        {kicker}
      </p>
      <h2>{title}</h2>
      <p className="lab-head-lead">{lead}</p>
    </header>
  );
}

function Simulator({
  spec,
  values,
  onChange,
  result,
}: {
  spec: SimSpec;
  values: Record<string, string>;
  onChange: (id: string, value: string) => void;
  result: ReturnType<SimSpec['compute']> | null;
}) {
  return (
    <div className="sim">
      <p className="sim-intro">{spec.intro}</p>

      <div className="sim-grid">
        {spec.fields.map((field) => (
          <label className="sim-field" key={field.id}>
            <span>{field.label}</span>
            {field.options ? (
              <select value={values[field.id] ?? field.options[0]!.value} onChange={(e) => onChange(field.id, e.target.value)}>
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="sim-input">
                <input
                  type="number"
                  inputMode="decimal"
                  value={values[field.id] ?? ''}
                  placeholder={field.placeholder ?? '—'}
                  onChange={(e) => onChange(field.id, e.target.value)}
                />
                {field.unit && <em>{field.unit}</em>}
              </span>
            )}
          </label>
        ))}
      </div>

      {result && (
        <div className="sim-result" data-tone={result.tone}>
          <div className="sim-headline">
            <strong>{result.headline}</strong>
            <span>{result.unit}</span>
          </div>
          <p className="sim-verdict">{result.verdict}</p>

          {result.rows.length > 0 && (
            <table className="sim-rows">
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.label} data-tone={row.tone ?? 'muted'}>
                    <th scope="row">{row.label}</th>
                    <td>{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {result.note && <p className="sim-note">{result.note}</p>}
        </div>
      )}

      <p className="sim-warn">
        The simulator reproduces the workbook’s arithmetic on readings you take. It
        cannot replace the machine — a study that needs a weigh scale still needs one.
      </p>
    </div>
  );
}

/**
 * The sheet, as text the trainer can read.
 *
 * A submission is a row in the admin review queue, not a file. The trainer
 * reads it to answer one question: did this member take a reading that means
 * anything, and can they say what it showed? So the note carries the readings
 * and the conclusion, and the prose of the procedure is left out — the trainer
 * has the workbook for that.
 */
function sheetNote(
  study: Study,
  sheet: Record<string, string>,
  result: ReturnType<SimSpec['compute']> | null,
  hasReadings: boolean,
): string {
  const lines: string[] = [];
  const field = (id: string, label: string) => {
    const value = (sheet[id] ?? '').trim();
    if (value) lines.push(`${label}: ${value}`);
  };

  lines.push(`Workbook tab: ${study.tab}`);
  field('name', 'Student');
  field('matric', 'Matric / staff no.');
  field('group', 'Class / group');
  field('date', 'Date of practical');
  field('machine', 'Machine');
  field('material', 'Material');

  if (result && hasReadings) {
    lines.push('', `Result: ${result.headline} ${result.unit}`);
    lines.push(`Against the target: ${result.verdict}`);
    for (const row of result.rows) lines.push(`${row.label}: ${row.value}`);
  } else {
    lines.push('', 'No simulator readings were entered.');
  }

  const conclusion = (sheet['conclusion'] ?? '').trim();
  lines.push('', 'Conclusion:', conclusion || '(not written)');
  return lines.join('\n');
}

/**
 * Send the jobsheet to the trainer.
 *
 * The sheet itself lives on the device. Sending it is a deliberate act: it puts
 * the member's readings and their own words into the review queue, where the
 * trainer marks them. Nothing is sent while they are still typing.
 */
function SendSheet({
  moduleSlug,
  title,
  notes,
  photos,
  disabled,
}: {
  moduleSlug: string;
  title: string;
  notes: string;
  photos: readonly SheetPhoto[];
  disabled: boolean;
}) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');

  /*
   * Upload the evidence first, then the submission.
   *
   * The order matters: a submission row must never point at a photo that failed
   * to store. If an upload fails, nothing is written and the member is told
   * which photo was the problem.
   */
  async function uploadPhotos(): Promise<{ url: string; name: string }[]> {
    const stored: { url: string; name: string }[] = [];
    for (const [index, photo] of photos.entries()) {
      const blob = await fetch(photo.src).then((response) => response.blob());
      const file = new File([blob], `evidence-${index + 1}.jpg`, { type: 'image/jpeg' });
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/portal/upload', { method: 'POST', body: form });
      const body = (await response.json()) as { ok?: boolean; url?: string; error?: string };
      if (!response.ok || !body.ok || !body.url) {
        throw new Error(body.error ?? `Photo ${index + 1} could not be uploaded.`);
      }
      stored.push({ url: body.url, name: photo.caption || `Photo ${index + 1}` });
    }
    return stored;
  }

  async function send() {
    setState('sending');
    setMessage('');
    try {
      const uploaded = photos.length > 0 ? await uploadPhotos() : [];
      const withEvidence = uploaded.length
        ? `${notes}\n\nEvidence: ${uploaded.map((item) => `${item.name} — ${item.url}`).join('\n')}`
        : notes;

      const response = await fetch('/api/portal/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moduleSlug,
          title,
          notes: withEvidence,
          fileUrl: uploaded[0]?.url ?? '',
        }),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !body.ok) {
        setState('error');
        setMessage(body.error ?? 'The sheet could not be sent.');
        return;
      }
      setState('sent');
    } catch {
      setState('error');
      setMessage('Could not reach the server. Check your connection.');
    }
  }

  if (state === 'sent') {
    return (
      <span className="sheet-sent" role="status">
        ✓ Sent to your trainer
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        className="portal-button"
        onClick={() => void send()}
        disabled={disabled || state === 'sending'}
        title={disabled ? 'Enter the readings in the simulator tab first' : undefined}
      >
        {state === 'sending' ? 'Sending…' : 'Send to trainer'}
      </button>
      {state === 'error' && (
        <span className="sheet-send-error" role="alert">
          {message}
        </span>
      )}
    </>
  );
}

/* ============================================================== jobsheet */

function Jobsheet({
  lesson,
  moduleSlug,
  study,
  sheet,
  onChange,
  result,
  photos,
  onPhotos,
  hasReadings,
  steps,
  confirmed,
}: {
  lesson: Lesson;
  moduleSlug: string;
  study: Study;
  sheet: Record<string, string>;
  onChange: (id: string, value: string) => void;
  result: ReturnType<SimSpec['compute']> | null;
  /** Photo evidence, kept on the device until the sheet is sent. */
  photos: readonly SheetPhoto[];
  onPhotos: (next: readonly SheetPhoto[]) => void;
  /**
   * Whether the simulator holds any reading at all.
   *
   * Without this the sheet printed `0.00 g` and `0.000 g` for a study nobody had
   * measured: the arithmetic is correct and the page says a spread of zero,
   * which is the best possible result. A form that reports a perfect score
   * before it has been filled in is worse than an empty one.
   */
  hasReadings: boolean;
  steps: readonly string[];
  confirmed: Set<number>;
}) {
  const print = () => window.print();

  /*
   * A blank sheet and a filled one are different documents.
   *
   * The printed form gets handed out at the machine and written on by hand, but
   * a member who wants to record a completed practical wants the readings on it.
   * Two print actions, one setting apart: `blank` hides the typed values and
   * clears the readings table so the paper has ruled space for a pen.
   */
  const [blank, setBlank] = useState(false);

  const printVersion = (asBlank: boolean) => {
    setBlank(asBlank);
    /* The sheet renders with the new state before the dialog opens, so the
       printed page matches the button that was pressed. */
    window.setTimeout(() => window.print(), 60);
  };

  return (
    <>
      <div className="sheet-toolbar no-print">
        <div>
          <h2>Practical jobsheet</h2>
          <p>
            Fields save on this device as you type and never leave it. Leave any field
            blank to write it by hand on the printed page.
          </p>
        </div>
        <div className="sheet-actions">
          <button type="button" className="portal-button portal-button-secondary" onClick={() => printVersion(true)}>
            Blank jobsheet
          </button>
          <button type="button" className="portal-button portal-button-secondary" onClick={() => printVersion(false)}>
            Print / save as PDF
          </button>
          <SendSheet
            moduleSlug={moduleSlug}
            title={`${study.title} — jobsheet`}
            notes={sheetNote(study, sheet, result, hasReadings)}
            photos={photos}
            disabled={!hasReadings}
          />
        </div>
      </div>

      <article className="jobsheet" data-blank={blank}>
        <header className="jobsheet-head">
          <div>
            <p className="jobsheet-kicker">Scientific Molding Training Series</p>
            <h1>{study.title}</h1>
            <p className="jobsheet-sub">
              {study.tab} · Master Molder I · Module 1
            </p>
          </div>
          <div className="jobsheet-code">
            <strong>M1</strong>
            <span>{lesson.slug}</span>
          </div>
        </header>

        <div className="jobsheet-meta">
          {[
            ['name', 'Student name'],
            ['matric', 'Matric / staff no.'],
            ['group', 'Class / group'],
            ['date', 'Date of practical'],
            ['machine', 'Machine'],
            ['material', 'Material'],
          ].map(([id, label]) => (
            <label key={id}>
              <span>{label}</span>
              <input
                value={blank ? '' : (sheet[id!] ?? '')}
                onChange={(e) => onChange(id!, e.target.value)}
                placeholder="—"
              />
            </label>
          ))}
        </div>

        <section className="jobsheet-block">
          <h2>Purpose</h2>
          <p>{study.purpose}</p>
        </section>

        <section className="jobsheet-block">
          <h2>Procedure and confirmation</h2>
          <ol className="jobsheet-steps">
            {steps.map((step, index) => (
              <li key={step.slice(0, 40)} data-done={confirmed.has(index)}>
                <span className="jobsheet-tick" aria-hidden="true">
                  {confirmed.has(index) ? '✓' : ''}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="jobsheet-block">
          <h2>Readings</h2>
          {blank ? (
            <div className="jobsheet-blank" aria-hidden="true" />
          ) : result && hasReadings ? (
            <table className="jobsheet-table">
              <tbody>
                <tr>
                  <th scope="row">Result</th>
                  <td className="num">
                    {result.headline} {result.unit}
                  </td>
                </tr>
                {result.rows.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td className="num">{row.value}</td>
                  </tr>
                ))}
                <tr data-kind="verdict">
                  <th scope="row">Against the workbook target</th>
                  <td>{result.verdict}</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <p className="jobsheet-blank">
              Record your readings on the simulator tab, or write them in the space below.
            </p>
          )}

          <div className="jobsheet-lines" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </section>

        <section className="jobsheet-block jobsheet-evidence">
          <h2>Evidence</h2>
          <p className="jobsheet-hint no-print">
            Photos stay on this device until you send the sheet. Crop each one so the
            gauge or the part fills the frame — a wide shot of the bench proves nothing.
          </p>
          <div className="no-print">
            <PhotoAttachments photos={photos} onChange={onPhotos} />
          </div>

          {/* On paper the photos print in their frames, so the evidence travels
              with the sheet even when it is printed rather than sent. */}
          {photos.length > 0 && (
            <div className="jobsheet-photo-grid">
              {photos.map((photo) => (
                <figure key={photo.id} className="jobsheet-photo">
                  <div className="jobsheet-photo-frame">
                    <img src={photo.src} alt={photo.caption || 'Evidence'} style={cropStyle(photo.crop)} />
                  </div>
                  {photo.caption && <figcaption>{photo.caption}</figcaption>}
                </figure>
              ))}
            </div>
          )}
        </section>

        <section className="jobsheet-block">
          <h2>Conclusion</h2>
          <label className="jobsheet-area">
            <span>What the study showed, whether it passed, and what you will do about it.</span>
            <textarea
              rows={4}
              value={sheet.conclusion ?? ''}
              onChange={(e) => onChange('conclusion', e.target.value)}
              placeholder="Write here, or leave blank to write by hand."
            />
          </label>
        </section>

        <section className="jobsheet-block">
          <h2>Sign-off</h2>
          <div className="jobsheet-sign">
            <label>
              <span>Student signature</span>
              <input value={sheet.studentSign ?? ''} onChange={(e) => onChange('studentSign', e.target.value)} />
            </label>
            <label>
              <span>Trainer signature</span>
              <input value={sheet.trainerSign ?? ''} onChange={(e) => onChange('trainerSign', e.target.value)} />
            </label>
            <label>
              <span>Date</span>
              <input value={sheet.signDate ?? ''} onChange={(e) => onChange('signDate', e.target.value)} />
            </label>
          </div>
        </section>

        <footer className="jobsheet-foot">
          Workbook tab: {study.tab} · {study.target}
        </footer>
      </article>
    </>
  );
}

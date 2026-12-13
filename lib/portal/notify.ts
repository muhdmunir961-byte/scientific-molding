/**
 * Portal notifications — two emails, no more.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY ONLY TWO
 *
 *  A member sends a jobsheet and nothing tells the trainer; the trainer marks
 *  it and nothing tells the member. Those two silences are what make a portal
 *  feel like a filing cabinet rather than a course. Everything else — a new
 *  forum reply, a new document, a progress change — would be noise that trains
 *  people to ignore the address.
 *
 *  ── Why it never fails the request ──────────────────────────────────────
 *  The submission is already written when the mail is attempted. If Resend is
 *  down or the key is missing, the row is still there and the trainer will see
 *  it in the queue. Throwing here would show the member an error for work that
 *  was in fact recorded, and they would send it again.
 *
 *  ── Why it mirrors the contact route ────────────────────────────────────
 *  `RESEND_API_KEY`, the same sender, the same test-mode log. A second pattern
 *  for the same job is a second thing to break.
 * ════════════════════════════════════════════════════════════════════════
 */

const SENDER = 'Scientific Molding Training Series <onboarding@resend.dev>';

/** Where trainer mail goes. Falls back to the trainer's own account. */
function trainerAddress(): string {
  return process.env.PORTAL_TRAINER_EMAIL || 'hafiedzzul@gmail.com';
}

function siteUrl(): string {
  return (process.env.PORTAL_BASE_URL || 'https://scientificmoldings.com').replace(/\/+$/, '');
}

/** Escape anything a member typed before it goes into an HTML email. */
function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrap(title: string, body: string): string {
  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#fbf9f4;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#2a2a2a">
  <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e6e1d8;border-radius:12px;overflow:hidden">
    <div style="padding:18px 22px;border-bottom:1px solid #efeae1">
      <p style="margin:0;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#c24d10;font-weight:700">Scientific Molding Training Series</p>
      <h1 style="margin:6px 0 0;font-size:18px;line-height:1.3">${esc(title)}</h1>
    </div>
    <div style="padding:18px 22px;font-size:14px;line-height:1.6">${body}</div>
    <div style="padding:14px 22px;border-top:1px solid #efeae1;font-size:12px;color:#6b6b63">
      Sent by the member portal. Reply to this address to reach the trainer.
    </div>
  </div>
</body></html>`;
}

async function deliver(to: string, subject: string, html: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.info(
      [
        '',
        '┌──────────────────────────────────────────────────────────┐',
        '│  PORTAL MAIL — TEST MODE (no RESEND_API_KEY set)         │',
        '│  No email was sent. The message is logged below.         │',
        '└──────────────────────────────────────────────────────────┘',
        `  to      : ${to}`,
        `  subject : ${subject}`,
        '',
      ].join('\n'),
    );
    return;
  }

  try {
    const { Resend } = await import('resend');
    const resend = new Resend(apiKey);
    await resend.emails.send({ from: SENDER, to, subject, html });
  } catch (error) {
    /* The row is already written. Losing the email must not lose the work. */
    console.error('[portal] notification failed:', error);
  }
}

/**
 * A member sent a jobsheet.
 *
 * The trainer needs three things to decide whether to open it: who sent it,
 * which study, and whether the readings passed. The verdict is in the note the
 * client built, so it is quoted rather than recomputed here.
 */
export async function notifyTrainerOfSubmission(input: {
  memberName: string;
  memberEmail: string;
  title: string;
  moduleSlug: string;
  notes: string;
  hasFile: boolean;
  submissionId: string;
}): Promise<void> {
  const link = `${siteUrl()}/admin/portal/submissions`;
  const excerpt = input.notes.split('\n').filter(Boolean).slice(0, 14).join('\n');

  const html = wrap(
    'A jobsheet has been sent',
    `<p style="margin:0 0 14px"><strong>${esc(input.memberName)}</strong> (${esc(input.memberEmail)}) sent <strong>${esc(input.title)}</strong>.</p>
     <p style="margin:0 0 14px;color:#6b6b63;font-size:13px">Module ${esc(input.moduleSlug)}${input.hasFile ? ' · with photo evidence' : ''}</p>
     <pre style="margin:0 0 16px;padding:12px;background:#fdfbf7;border:1px solid #efeae1;border-radius:8px;font-size:12px;line-height:1.55;white-space:pre-wrap">${esc(excerpt)}</pre>
     <p style="margin:0"><a href="${link}" style="display:inline-block;padding:10px 16px;background:#e8631c;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Open the review queue</a></p>`,
  );

  await deliver(trainerAddress(), `Jobsheet sent — ${input.title}`, html);
}

/** The trainer marked a submission. */
export async function notifyMemberOfReview(input: {
  memberEmail: string;
  memberName: string;
  title: string;
  status: string;
  feedback: string;
  score: number | null;
}): Promise<void> {
  const passed = input.status === 'passed' || input.status === 'accepted';
  const link = `${siteUrl()}/portal/profile`;

  const html = wrap(
    passed ? 'Your jobsheet was accepted' : 'Your jobsheet has been reviewed',
    `<p style="margin:0 0 14px">Hello ${esc(input.memberName || 'there')},</p>
     <p style="margin:0 0 14px"><strong>${esc(input.title)}</strong> has been reviewed${
       input.score !== null ? ` and marked <strong>${input.score}%</strong>` : ''
     }.</p>
     ${
       input.feedback
         ? `<p style="margin:0 0 16px;padding:12px;background:#fdf6dd;border-left:3px solid #d9a520;border-radius:8px;font-size:13px">${esc(input.feedback)}</p>`
         : ''
     }
     <p style="margin:0"><a href="${link}" style="display:inline-block;padding:10px 16px;background:#e8631c;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Open your record</a></p>`,
  );

  await deliver(
    input.memberEmail,
    passed ? `Accepted — ${input.title}` : `Reviewed — ${input.title}`,
    html,
  );
}

# Member portal

The portal is the member-facing half of the site: seven training modules, the
documents that go with them, practical submissions, a forum, a job board and one
knowledge check per module. It lives under `/portal` and is managed from
`/admin/portal`.

## What is where

| Area | Route | Who |
| --- | --- | --- |
| Sign in | `/portal/login` | Public |
| Waiting room | `/portal/pending` | Signed in, not yet active |
| Dashboard | `/portal` | Active member |
| Modules | `/portal/modules`, `/portal/modules/<slug>` | Active member |
| Lesson | `/portal/modules/<slug>/lessons/<lesson>` | Active member |
| Library | `/portal/library` | Active member |
| Forum | `/portal/forum`, `/portal/forum/<id>` | Active member |
| Jobs | `/portal/jobs` | Active member |
| Quiz | `/portal/quiz/<slug>` | Active member |
| Profile | `/portal/profile` | Active member |
| Members & approvals | `/admin/portal` | Admin session |
| Library manager | `/admin/portal/library` | Admin session |
| Jobs manager | `/admin/portal/jobs` | Admin session |
| Submission review | `/admin/portal/submissions` | Admin session |
| Forum moderation | `/admin/portal/forum` | Admin session |
| Quiz builder | `/admin/portal/quizzes` | Admin session |
| Lesson videos | `/admin/portal/videos` | Admin session |

## Access model

A member enters when **all** of these are true:

1. `status = approved`
2. the role is `member`, `trainer`, `admin` or `owner`
3. today is on or after `access_start` (or no start date is set)
4. today is on or before `access_end` (or no end date is set)

`owner` is the exception: it is always active. The owner's account is the one
that owns the material, so a date passing must not lock them out of it.

Every other state has its own page message: waiting for approval, declined,
suspended, not started yet, access ended. The member is never shown an empty
dashboard that looks broken.

The session cookie proves identity only. The user row is re-read on every
request, so suspending an account or shortening its window takes effect on the
next click rather than at the next sign-in.

## Sign-in

**Google** is the primary path. It requires an OAuth client:

1. Google Cloud Console → APIs & Services → Credentials → Create credentials →
   OAuth client ID → Web application.
2. Authorised redirect URI:
   `https://scientificmoldings.com/api/portal/auth/google/callback`
3. Put the client id and secret in `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
   and redeploy.

A first sign-in creates a `pending` account. Google proves the address belongs
to that person; it says nothing about whether they are a customer, so approval is
always a human decision.

**There is no other way in.** The one-time access code and the demo login were
both removed. Sign-in is Google only, which means exactly one identity per
person and one thing to support.

## Adding an address

The only way to create an account Google did not is `/admin/portal` → **Add an
email**. That is how the owner's own address gets in — you cannot approve a row
that does not exist yet — and how a paying customer is let in on the day they
enrol.

An address added there is created `approved`, so it can sign in immediately. A
sign-in that arrives by itself is created `pending` and waits for approval: Google
proves the address belongs to that person, and says nothing about whether they
are a customer.

Roles: `member`, `trainer`, `admin`, `owner`. `owner` carries every staff right
and never expires.

## Datastore

Cloudflare D1 (SQLite). Tables are created on first use by
`lib/portal/db.ts` → `ensureSchema()`, and every statement is `IF NOT EXISTS`, so
there is no separate migration runner.

Set:

```
PORTAL_D1_ACCOUNT_ID=
PORTAL_D1_DATABASE_ID=
PORTAL_D1_TOKEN=
```

The token only needs **D1 Read** and **D1 Edit**. Do not reuse an account-wide
token.

If the variables are missing the portal renders its pages but every read fails
with a visible "datastore not configured" message. It does not fall open.

## Files

Uploads (PDF, XLSX, DOCX, PPTX, CSV, ZIP, 20 MB) go to Cloudflare R2 under
`portal/files/…` using the same bucket and credentials as the site images. That
matters because Coolify replaces the container on every deploy: a document
written to the container filesystem would 404 the next day.

## Content

- **Modules** — titles, days and levels come from `content/modules.json`
  (shared with the public site). Member-facing summaries, outcomes and topics
  live in `content/portal/modules.json`.
- **Documents** — managed in `/admin/portal/library`, grouped by kind
  (`material`, `scope`, `sop`, `jobsheet`, `format`).
- **Quizzes** — one per module, built in `/admin/portal/quizzes`. The answer key
  never leaves the server: the quiz page receives prompts and options only, and
  `POST /api/portal/quiz/<slug>` marks the attempt against the stored key.
- **Forum** — plain text, rendered escaped by React. Trainers and portal admins
  can pin, lock and delete; members can delete their own threads.
- **Jobs** — short listings that link out to the employer. No application data
  is collected on this server.

## Security notes

- Portal session: HMAC over `userId.expiry`, httpOnly, SameSite=Lax,
  `Secure` in production, seven-day lifetime.
- OAuth state is a random nonce in a ten-minute httpOnly cookie and is compared
  on the callback.
- Only `email_verified` Google profiles are accepted.
- Admin routes and pages use the existing admin session; the portal does not
  alter it.
- Uploads are validated by MIME allow-list and size, and the stored key is built
  server-side from a random id — a filename never chooses the path.

## The course itself

`content/portal/lessons.json` is the single source of the syllabus: seven
modules, 27 lessons, each with a summary, sections, key points and a practice
task. `lib/portal/curriculum.ts` types it and overlays the videos; nothing else
authors a lesson.

Progress weights **lessons 2×**, documents 1× and the module quiz 1× — the
reading is the course, the paperwork is evidence. A lesson key is
`<module-slug>/<lesson-slug>`, and it is stored that way in `portal_progress`
(`item_type = 'lesson'`) so one module's lesson cannot collide with another's.

The dashboard links straight at the next unfinished **lesson**, not at the next
module: a syllabus page is not a next step, and "continue module" was the point
in the course where people stopped.

## Videos

`content/portal/videos.json` maps `<module>/<lesson>` to a video:

```json
{ "id": "…", "shape": "4:3", "start": 12, "end": 45, "focusX": 30, "focusY": 65 }
```

- `shape` — `16:9`, `4:3`, `1:1` or `9:16`. It sets the player box. YouTube
  cannot crop an embed, so a vertical clip shown in a 16:9 box is the "small
  video" problem: the fix is a frame the shape of the content.
- `start` / `end` — seconds, passed to the embed so the scrubber still reflects
  the real video.
- `focusX` / `focusY` — 0–100, dragged in the panel's preview. It positions the
  poster crop; a playing video is centred by YouTube.

The trainer sets all of this from `/admin/portal/videos`, which commits the file
through the GitHub API. **The file is imported at build time**, so a saved video
reaches the live site on the redeploy that the commit triggers — not instantly.

Note the split: `lib/portal/video-frame.ts` is pure (types, id parsing, embed
URL); `lib/portal/videos.ts` reads and commits the file. A page must import the
former — importing the store pulls in `node:fs/promises`, which Turbopack refuses
to bundle into a page chunk and which fails `next build`.

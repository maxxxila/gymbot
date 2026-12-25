# MAXREP

Workout tracker and Telegram Mini App with personal accounts. Version 0.10.0.

- App: https://maxxxila.github.io/gymbot/
- Telegram: https://t.me/maxxxila_gymbot/mxgm

The frontend is static HTML/CSS/JavaScript, published from `main` by GitHub Pages.
The Cloudflare frontend at https://maxxxilagymbot.tutov-bim.workers.dev also builds
from this repository. Root `wrangler.jsonc` publishes only the allowlisted
browser assets assembled by `scripts/build-static.cjs`. The Telegram/API Worker
has its own config in `worker/wrangler.jsonc` and a separate Cloudflare account.
`index.html` loads `program.js` (default program, translations and aliases),
`app.js` (state and behavior), `features.js` (accounts, alerts, feedback and optional GPT), and `style.css`. The older `premium-*.js` files
are historical and are not loaded. The approved `angel-hero.webp` is unchanged.

## Local preview

Run `python -m http.server 8765 --bind 127.0.0.1` here and open
http://127.0.0.1:8765/.

## Data

Existing `maxxxila-gym-v1` localStorage data and settings remain intact.
Telegram accounts use separate localStorage keys ending in their user ID. The
server verifies Telegram's signed initData before reading or writing D1 rows.
Only the verified original owner (Telegram username `maxxxila`) can automatically
migrate this installation's legacy unscoped records. The source is never removed.
While the account server is unavailable, the original owner's Telegram app can
continue reading and saving the existing device log under its old keys. The local
username hint never authorizes a copy or upload: the server must verify the owner
before switching to personal storage. Other Telegram users use their own cache.
Other accounts answer three questions on first launch (see below) and start without
the owner's loads.
Each set saves locally immediately and queues a personal cloud save.
Exercise templates are optional `plan` data in the same backup. Editing preserves
completed sets. Previous completed sessions supply starting weights and reps.
The rest timer stores its absolute deadline separately and resumes after reload.

Telegram synchronizes workouts, program, profile, preferences and feedback through
the Worker and its D1 `DB` binding. Standalone browsers work locally without login.
Revision checks prevent silent overwrites. Disjoint changes merge; conflicting
edits pause synchronization and offer exports and an explicit choice. Original
copies are retained locally. D1 saves a daily previous version, and also backs up
before removing completed records. Settings can export the last ten saved versions.
JSON export/import remains available for manual transfer.
Import replaces history and templates after confirmation and validates the whole
backup before writing. Invalid stored data is kept intact and can be downloaded.
Concurrent windows stop saving when another window changes the data.

## Exports in Telegram (0.8.3)

Telegram's in-app browser cannot save `blob:` downloads, so inside Telegram every
export is posted to the Worker's `/api/export`, which sends it with `sendDocument`
to the verified user's own bot chat. If that fails the app offers the system share
sheet (when available) and copying the text. Standalone browsers download directly.

## Achievements and training days (0.5.3)

Achievements are computed from saved history, so badges already earned are
granted retroactively and nothing extra is stored or synced. A per-account
localStorage list only remembers which badges were already announced. The
header shows a dumbbell counter of calendar days with at least one logged set.
Weight fields accept `12.5` and `12,5` (iOS Russian decimal keyboard). The
default interface scale is one step smaller, and the viewport disables iOS
focus zoom.

## Profile, friends and coach mode (0.6.0)

`social.js` adds a profile page (header avatar): avatar rings unlocked by
achievements, the full achievement grid (36 badges), friends and coach mode.
Invite links are `https://t.me/maxxxila_gymbot/mxgm?startapp=f_<code>` (friend)
or `c_<code>` (coach); the Mini App reads `start_param` and asks the user to
accept. Friends see only a summary: training days, workout count, this week's
count and the latest workout title. A coach sees completed sets of the last
20 workouts only after the trainee accepts; either side can remove the link.
The selected ring is stored locally and in the Worker's `social_profiles`
table, never in the synced workout state. Requires Worker 0.6.0.

## Weight progression and coach programs (0.7.0)

`plan.js` adds double progression. For each planned exercise the app looks at
the last workout where it was logged (any day). The working sets are the sets at
the heaviest weight; when there are at least two of them (one if the plan has a
single set) and each reached the planned reps plus a headroom (default +2), the
next workout starts at weight + step with reps back at the plan. Lighter warm-up
sets of a pyramid keep their weight. Steps: 2.5 kg, dumbbells 2 kg, at most 1 kg
below 15 kg; all configurable in Settings → Weight progression, fractional steps
allowed. The exercise card shows the increase and a "keep" button.

A coach can open a trainee in the profile and edit their program (titles,
exercises, weight, sets, reps, rest). The Worker (`PUT /api/social/trainee/plan`)
checks the coach link and revision, keeps a backup, writes `plan` plus a
`coachPlan` marker into the trainee's state and notifies the trainee in the bot.
The trainee sees a banner with the changed days and can restore the previous
program. New coach weights apply to the next workout of that exercise, then the
normal progression continues. Requires Worker 0.7.0.

## Workouts built from logs (0.8.0)

`auto.js` treats each program row as a slot and picks today's exercise from the
logs. Rules, per slot and program day: rated hard twice in a row, or no growth in
estimated 1RM (compound: 3 workouts, first compound of the day: 4), or 3 workouts
of the same isolation exercise → swap to another exercise of the same movement
group. At most two swaps per workout; an exercise due for a weight increase stays.
Replacements come only from `CATALOG`; custom and timed exercises are never
replaced, and nothing is rotated while a coach program is active. Candidates are
ordered by: not declined, not planned on another day, least recently done.
Technique-sensitive lifts are never chosen automatically for beginners; they can
pick one by hand if such lifts are already in their log.
A new exercise starts with an empty weight. After a break of more than 14 days
weights drop about 10%; after two workouts rated 9+ isolation loses one set (min 2).

Spellings (0.8.2): `SPELLINGS` maps common hand-typed names to catalogue exercises.
A hand-picked exercise for the same movement also counts as the slot's exercise.
Weights stay with the exact name; names with different notes in brackets (per side /
total) are never compared for growth. Isolation work that is still growing is not
rotated. A pyramid with more sets than planned keeps its heaviest set.

Slot data (`slot`, `auto`, `keep`, `skip`) lives on session exercises, so no Worker
change is needed. Settings → My program → "Build workouts from my logs"
(`profile.adaptive`) turns it off. Test: `node tests/auto.cjs`.

Basis: ACSM 2026 resistance training update (consistency over complexity, machines
and free weights both work) and Kassiano et al. 2022, PMID 35438660 (systematic
variation helps, frequent random changes may hinder). The exact thresholds above are product
choices, not values from those papers.

## First-run questionnaire (0.9.0)

`onboarding.js` asks a new user for experience, goal and training days, previews the
week and builds the program. It is shown only when the account has no profile, no
logged sets, no coach program and an untouched starter program; inside Telegram it
also waits for the server, so an existing user on a new phone is never asked. Skipping
keeps the simple three-day program. Existing programs and history are not changed.

Beginners train the whole body on 1–3 days and alternate upper/lower from 4 days, on
exercises without the instructor warning. Experienced users get full body on 1–2 days,
upper/lower/full on 3, upper/lower twice on 4, upper/lower/push/pull/legs on 5 and
push/pull/legs twice on 6. With 2–6 days, chest, back and legs are trained at least
twice a week. All exercises come from `CATALOG` (plus the plank), so `auto.js` rotates
them. Catalogue rows without a load start with an empty weight instead of 0 kg.

Basis: the ACSM 2026 update (each major muscle group at least twice a week; heavy
loads for strength, more weekly sets for muscle) and Ramos-Campo et al. 2024, PMID
38595233 (split and full body give similar results at equal volume). The exact
templates, sets and reps are product choices, not values from those sources.

## Program import (0.10.0)

Settings → Program → "Import program" (also on the first-run questionnaire) reads
`.md`, `.txt`, `.csv`/`.tsv`, `.xlsx`, `.docx`, `.pdf` and `.json` on the device.
`import-parse.js` turns any of them into days, exercises, sets, reps, weight and rest;
`import.js` shows an editable preview and saves nothing until it is confirmed.

- MAXREP Markdown (`## Day — group`, `- Exercise: weight × reps, ...`) keeps every set.
  A dated workout log becomes a program from the latest workout of each kind.
- `3×10` is sets × reps and `60×10` is weight × reps. When a file is ambiguous the
  preview offers to switch the reading. `8–12` reps are saved as 8.
- An empty or zero weight means "to pick": the workout uses the last logged weight of
  that exercise or asks for one. Bodyweight exercises stay at 0.
- Loads from the file apply until the exercise is logged after the import; then the
  usual progression rules continue. Older workouts do not swap imported exercises.
- Unknown exercises are added to the directory (`exercises`), which feeds quick log and
  the name suggestions. The previous program is kept in "My programs" (`programs`, up to
  20). Rows may carry a sixth value `{at, sets?}`: import time and per-set loads.

PDF text is read with `vendor/pdf*.mjs` (pdfjs-dist 4.10.38 legacy build, Apache 2.0),
loaded only when a PDF is opened. Scanned PDFs, old `.doc`/`.xls` and files over 10 MB
are refused with an explanation.

iOS does not let web apps or Mini Apps appear in the share sheet (WebKit bug 194593).
The supported route is Share → Telegram → the bot chat: the bot replies with a button
that opens the preview. Requires Worker 0.10.0; **deploy the Worker first**, because
older Workers reject states that contain `programs` or `exercises`.

## Training and optional GPT

After finishing, users can record duration, effort (1–10), notes and exercise
ratings. Two complete, equally loaded sessions rated easy may add one rep to a
future session, capped at 12; loads and past records are not raised or rewritten.
The profile and starter template work without GPT. Beginner references link to
the ACSM progression position stand. A zero initial load means the trainee must
select their own load, not a recommended working weight.

Users choose any 1–7 weekdays in Settings → My program. Saving the profile only
stores the selection. Save and apply days moves existing templates in order;
additional days repeat templates. "Build a program from my profile" uses the saved
experience, goal and weekdays. Neither action rewrites history or already opened sessions. Legacy
profiles without a weekday list use their existing program's days.

For beginners, known technique-sensitive free-weight exercises display a warning
icon and an instructor supervision note. The rule recognizes Russian/English
names (deadlifts, barbell presses/squats and related movements); unknown custom
names are not automatically classified. This is a UI annotation, not a change
to the workout or a personalized assessment. Technique reference:
https://www.acefitness.org/continuing-education/certified/may-2025/8865/the-ace-do-it-better-series-the-romanian-deadlift/

Rest alerts support sound, vibration, both and silent modes. Web Audio is unlocked
by a user gesture. Mobile operating systems may suspend timers/audio in the
background; vibration depends on Telegram/device support.

GPT is optional BYOK. Each user enters their own OpenAI API key for that open app
session. The key stays in memory, is not stored in D1/localStorage or exported,
and is forwarded to OpenAI only when the user submits a question. The server
loads only that authenticated user's profile and latest six logged workouts.
Requests use GPT-6.1 Terra through Responses API with low reasoning effort,
`store:false` and a 3000-token output cap. Optional
web search is restricted to the configured primary fitness/health domains.
Responses are advice for review and never automatically modify records or plans.

## Checks

Install Playwright in a development environment, then run
`node tests/app-smoke.cjs`. Alternatively set `PLAYWRIGHT_PATH` to an existing
Playwright package directory. Set `CHROME_PATH` when Chrome is installed at a
different path. Tests use isolated browser storage and do not touch real workouts.

The browser suite covers manual and quick logging, ambiguity, undo, rest timer
restoration, editing templates without losing sets, finishing, history, progress,
JSON backup round trip, invalid import, English, text sizing, rest days, and
320–620 px layouts. Assets are fulfilled directly from disk for restricted hosts.

Dependency-free checks:

```
node tests/worker-smoke.cjs
node tests/accounts.cjs
node tests/features.cjs
node tests/plan.cjs
node tests/auto.cjs
node tests/export.cjs
node tests/onboarding.cjs
node tests/import.cjs
```

`node tests/onboarding-ui.cjs` checks the questionnaire and `node tests/import-ui.cjs`
the import of every file format in Chrome (same variables as `app-smoke.cjs`).

The account suite uses real SQLite through Python 3 and tests signed identities,
two-user isolation, expiry/tampering, revision conflicts, backups and a mocked
OpenAI request. Client tests run in isolated VM contexts with synthetic data.
They test migration, independent accounts, alert selection, feedback, optional
key privacy, adaptation and conflict recovery. They do not prove physical audio,
phone vibration or an actual paid OpenAI request.

Telegram BackButton, theme and haptics are optional integrations; the frontend
also works without Telegram. Real-device WebView and haptic behavior require a
manual check in Telegram. The Cloudflare bot is separate; see `worker/README.md`.

## Release

Keep `VERSION` in `app.js`, `version.json` and the asset query versions in
`index.html` aligned. Upload all frontend changes together, then verify the
GitHub Pages deployment. Settings provides a manual update check.


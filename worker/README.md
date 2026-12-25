# MAXREP Telegram bot

Cloudflare Workers handles `/start`, `/workout`, `/history`, `/progress`,
`/settings`, `/help`, `/donate`, and help/support callbacks in RU/EN.
The static frontend remains on GitHub Pages.

Worker URL: https://maxxxilagymbot.tessellate-tutov.workers.dev

## Configure

Deploy `worker/index.js` using `npx wrangler deploy --config worker/wrangler.jsonc` from the repository root
or the Cloudflare code editor. Production needs encrypted `BOT_TOKEN` and
`WEBHOOK_SECRET` secrets. Never commit either value.

Call `POST /setup` with `Authorization: Bearer <WEBHOOK_SECRET>` once after
configuration. This verifies the bot identity, registers the default/RU/EN command
menus, sets the MAXREP app button, registers `/webhook`, and checks its URL.
Do not drop queued Telegram updates during setup.

`GET /setup/status` with the same Authorization header returns the webhook URL,
queue size, Telegram's last delivery error, command list and menu button.
The public root only reports service version and configuration readiness.

Version 0.4.3 was configured and verified on 7 December 2026 (deployment
4ce07793). Telegram confirmed the webhook URL above with `/webhook` appended,
zero queued updates and all seven commands registered. The MAXREP app menu
button is installed. A real `/start` and the Help callback both returned replies
in Telegram; production logs confirmed incoming webhook requests.

Setup ran using a temporary scheduled handler from the authenticated Cloudflare
editor. That handler was removed before the final deployment; no recurring cron
trigger is configured. That deployment matched the v0.4.3 Worker source.
That frontend was checked on GitHub Pages at version 0.4.3. Launching the Mini App
on this desktop account displayed Telegram's terms confirmation; it was cancelled
without accepting terms. Native WebView rendering remains a manual check.

## Test

Run `node tests/worker-smoke.cjs`. It uses mocked Telegram API responses and
covers commands, languages, callbacks, setup, authorization and invalid updates.
It does not send messages to real users or prove a production webhook is live.

## Accounts in 0.5.0

The Worker also handles `/api/state` (GET/PUT), `/api/backups` (GET), and
`/api/coach` (POST). These routes require `Authorization: tma <initData>` signed
by Telegram for this bot, with an auth_date no older than 12 hours. User IDs in
the URL/body do not grant access. CORS permits only the GitHub Pages and the
production Cloudflare frontend origins.
No user-controlled SQL is interpolated.

Create the D1 tables using `worker/schema.sql` and bind the database as `DB`.
`worker/wrangler.jsonc` contains the database identifier (not a secret). Root
`wrangler.jsonc` deploys the separate static frontend, without bot secrets or D1.
State writes
use optimistic revisions; stale writes return HTTP 409 with that user's own
current state. D1 batches atomically preserve daily/destructive-change backups
before updating. Backups are accessible only with the same verified user ID.

The coach requires each user's own API key in that request. It is never stored
or logged by application code. Only the requesting account's last six workouts
and profile are forwarded, using `store:false`. No OpenAI key is needed for
saving, program generation, conservative progression, feedback or rest alerts.
Real OpenAI delivery requires a user key and is not covered by the mocked test.

## Production rollout: 8 December 2026

Worker v0.5.1 was deployed in `tessellate.tutov@gmail.com`'s account as active
version `1e48caae` at 12:27:41 UTC. The public root returned v0.5.1 with status
`ready`; `/api/state` without Telegram authorization returned `{"error":"auth"}`.
The existing `DB` binding was retained. A read-only query confirmed both
`accounts` and `account_backups` tables are available. No account rows or workout
records were inserted, modified or removed during these deployment checks.

The full Worker editor contents matched the repository source before deployment
(18,610 UTF-16 code units; FNV-1a 32-bit `68cb532f`). Existing bot secrets and
webhook configuration were retained. Frontend v0.5.1 was already live on GitHub
Pages and the separate Cloudflare frontend. Users need to reopen the Mini App in
Telegram to run their first authenticated sync. Actual iPhone history and a paid
OpenAI response were not inspected or tested during this rollout.

Worker v0.5.2 was subsequently deployed as active version `6daa0266` on the same
day. Profile validation now accepts 1–7 training days and an optional unique
`weekdays` list (Monday=0 through Sunday=6) matching that count. Existing profiles
without the new field remain valid. The schema, bot credentials, webhook and
account rows were unchanged by this update.


## Usage statistics in 0.5.4

Apply the new `app_users` and `bot_users` tables from `worker/schema.sql`
(all statements use `IF NOT EXISTS`). Each authenticated `GET /api/state`
updates `app_users`; each private bot message updates `bot_users`. Only the
numeric Telegram ID, first/last timestamps and a visit counter are stored.

`/stats` in the bot replies with total and 1/7/30-day active users, new users
this week, accounts with data, and the combined training days (dumbbells),
workouts and sets across all accounts. It answers only to the admin: the IDs in
the optional `ADMIN_IDS` variable (comma separated), otherwise the verified
Telegram username `maxxxila`. Anyone else gets the default reply. App activity
counts start when this version is deployed.

## Social in 0.6.0

Apply the `social_profiles`, `friends`, `coach_links` and `invites` tables from
`worker/schema.sql`. Routes (all require signed initData): `GET /api/social`,
`PUT /api/social/profile` (ring id + badge count), `POST/GET /api/social/invite`,
`POST /api/social/accept`, `DELETE /api/social/friend?id=`,
`DELETE /api/social/coach?id=` and `GET /api/social/trainee?id=` (coach only,
after the trainee accepted). Friends receive summaries, never sets or weights.

## Program files in 0.10.0

A document sent to the bot (max 10 MB, supported extension) gets a reply with a Mini App
button. Its URL carries the Telegram `file_id`, the file name and an HMAC over the
sender's ID and that `file_id`. `GET /api/import?f=&s=` requires signed initData, checks
the HMAC for the same user and streams the file from Telegram. The Worker stores neither
the file nor its name, so no D1 change is needed. `/api/state` also accepts the optional
`programs` and `exercises` lists; deploy this version before the 0.10.0 frontend.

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

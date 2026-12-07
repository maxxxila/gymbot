# MAXREP Telegram bot

Cloudflare Workers handles `/start`, `/workout`, `/history`, `/progress`,
`/settings`, `/help`, `/donate`, and help/support callbacks in RU/EN.
The static frontend remains on GitHub Pages.

Worker URL: https://maxxxilagymbot.tessellate-tutov.workers.dev

## Configure

Deploy `worker/index.js` using `npx wrangler deploy` from the repository root
or the Cloudflare code editor. Production needs encrypted `BOT_TOKEN` and
`WEBHOOK_SECRET` secrets. Never commit either value.

Call `POST /setup` with `Authorization: Bearer <WEBHOOK_SECRET>` once after
configuration. This verifies the bot identity, registers the default/RU/EN command
menus, sets the MAXREP app button, registers `/webhook`, and checks its URL.
Do not drop queued Telegram updates during setup.

`GET /setup/status` with the same Authorization header returns the webhook URL,
queue size, Telegram's last delivery error, command list and menu button.
The public root only reports service version and configuration readiness.

The Worker was uploaded through Cloudflare on 7 December 2026 (active version
874c20e6). Webhook registration and live command delivery remain unverified:
browser permission to open the Worker domain was declined. Complete the setup
request and check `/setup/status` before reporting the commands as operational.

## Test

Run `node tests/worker-smoke.cjs`. It uses mocked Telegram API responses and
covers commands, languages, callbacks, setup, authorization and invalid updates.
It does not send messages to real users or prove a production webhook is live.

History and progress stay in browser storage. Bot commands open the relevant
app screen; the Worker does not read or synchronize workout data.

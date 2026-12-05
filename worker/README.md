# MAXXXILA GYM bot

Cloudflare Workers backend. Deploy from the repository root using `npx wrangler deploy`.

Configure runtime secrets `BOT_TOKEN` and `WEBHOOK_SECRET` in Cloudflare. Register the webhook with an authenticated POST to `/setup` using `Authorization: Bearer <WEBHOOK_SECRET>`. Never commit secret values.

The frontend remains hosted on GitHub Pages.

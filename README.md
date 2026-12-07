# MAXREP

Personal workout tracker and Telegram Mini App. Version 0.4.3.

- App: https://maxxxila.github.io/gymbot/
- Telegram: https://t.me/maxxxila_gymbot/mxgm

The frontend is static HTML/CSS/JavaScript, published from `main` by GitHub Pages.
`index.html` loads `program.js` (default program, translations and aliases),
`app.js` (state and behavior), and `style.css`. The older `premium-*.js` files
are historical and are not loaded. The approved `angel-hero.webp` is unchanged.

## Local preview

Run `python -m http.server 8765 --bind 127.0.0.1` here and open
http://127.0.0.1:8765/.

## Data

Existing `maxxxila-gym-v1` localStorage data and
`maxxxila-gym-preferences` settings are retained. Each set saves immediately.
Exercise templates are optional `plan` data in the same backup. Editing preserves
completed sets. Previous completed sessions supply starting weights and reps.
The rest timer stores its absolute deadline separately and resumes after reload.

Data stays in the current browser/WebView. To move between a browser, Telegram,
or devices, export JSON from Settings and import it on the other device.
Import replaces history and templates after confirmation and validates the whole
backup before writing. Invalid stored data is kept intact and can be downloaded.
Concurrent windows stop saving when another window changes the data.

## Checks

Install Playwright in a development environment, then run
`node tests/app-smoke.cjs`. Alternatively set `PLAYWRIGHT_PATH` to an existing
Playwright package directory. Set `CHROME_PATH` when Chrome is installed at a
different path. Tests use isolated browser storage and do not touch real workouts.

The browser suite covers manual and quick logging, ambiguity, undo, rest timer
restoration, editing templates without losing sets, finishing, history, progress,
JSON backup round trip, invalid import, English, text sizing, rest days, and
320–620 px layouts. Assets are fulfilled directly from disk for restricted hosts.

Telegram BackButton, theme and haptics are optional integrations; the frontend
also works without Telegram. Real-device WebView and haptic behavior require a
manual check in Telegram. The Cloudflare bot is separate; see `worker/README.md`.

## Release

Keep `VERSION` in `app.js`, `version.json` and the asset query versions in
`index.html` aligned. Upload all frontend changes together, then verify the
GitHub Pages deployment. Settings provides a manual update check.

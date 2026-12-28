# table-tools

Phone-friendly D&D (and other) **table play aids** — combat decision trees, trackers, cheat sheets — hosted on GitHub Pages so you can open them mid-session.

|                   |                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------- |
| Table             | [jvanderen1.github.io/table-tools](https://jvanderen1.github.io/table-tools/)            |
| Gary Grapplesauce | [combat tool](https://jvanderen1.github.io/table-tools/#/tools/gary-grapplesauce-combat) |
| Source            | [github.com/jvanderen1/table-tools](https://github.com/jvanderen1/table-tools)           |

Character and UI context for that tool: [`src/tools/gary-grapplesauce-combat/README.md`](./src/tools/gary-grapplesauce-combat/README.md).

## Use at the table

Open [Table Tools](https://jvanderen1.github.io/table-tools/) on your phone. [Gary’s sheet](https://jvanderen1.github.io/table-tools/#/tools/gary-grapplesauce-combat) resumes the last tab you used. Bookmark [Play](https://jvanderen1.github.io/table-tools/#/tools/gary-grapplesauce-combat/play) or [Skill checks](https://jvanderen1.github.io/table-tools/#/tools/gary-grapplesauce-combat/roll/skills) to start there every time. Back and Forward keep your current turn in place.

Each tab has a hash route that works on GitHub Pages. Append `/play`, `/hp`, `/hp/heal`, `/roll`, `/roll/checks`, `/roll/skills`, `/status`, `/rest`, `/gear` or `/bio` to the sheet link. HP opens Damage and Roll opens Saves.

### Sync Gary between devices

You can play without an account. To sync, open **Settings → Sign in with Google** on the device with your latest save. Wait for **Synced**, then sign in with the same Google account on your other device. On a phone, tap the sliders in the top right to find **Settings**.

Gary’s combat sheet, gear, coins, biography, custom moves, playbooks, rolls, checkpoints and session recaps follow you. Each browser keeps its own favorites, tabs, preferences, undo history and API keys. Signing out stops sync and leaves your save on the device.

Play offline as usual. When you reconnect, edits to different sections merge. If both devices changed the same section, open **Settings** to compare the changes and choose a version for each conflict. Restoring a backup pauses sync until you sign in again.

For a second screen, open [Table display](https://jvanderen1.github.io/table-tools/#/tools/gary-grapplesauce-combat/display) on the laptop after signing in. Use your phone to play. The display shows combat stats, turn availability, conditions, buffs and the latest roll. Exit returns to the last tab on that device.

Open **History → Sessions** to start tracking a game. End the session to save the totals. **History → Saves** lets you name a checkpoint, compare it with the current sheet and restore selected sections. Each account keeps up to ten checkpoints and ten finished recaps.

### Offline and data safety

- A service worker (`vite-plugin-pwa`, `vite.config.ts`) precaches the app, icons, and fonts, so once opened it loads with no connection. `src/UpdatePrompt.tsx` checks for a new version on launch, whenever the app comes back to the foreground, and every five minutes while it stays open. The timer stops in the background so a long session does not keep the radio awake. If you haven’t tapped anything yet it reloads straight into the new version; otherwise a “New version ready · Reload” banner waits for you, so a reload never lands mid-fight. Saved data survives either way.
- Fonts are self-hosted (`@fontsource-variable/*`), no Google Fonts call.
- Tool state lives in IndexedDB under `table-tools:*`. The first open copies anything still in `localStorage` and leaves those old keys in place. The app asks the browser to keep the origin (`navigator.storage.persist()`). If a write fails, a banner stays up until you reload. The **Backup** button in the header saves and restores everything as a JSON file or text. Add the site to the Home Screen on iOS so Safari doesn’t clear it after a week unused.

## Develop

```bash
bun install
bun run dev
```

Checks run on every push and pull request (`.github/workflows/ci.yml`):

```bash
bun run lint          # oxlint
bun run format:check  # prettier
bun --bun tsc -b      # strict TypeScript
bun run test          # vitest unit tests
bun run test:e2e      # playwright use-case tests
bun run check         # lint, format, types, and unit tests
```

The first end-to-end run needs `bun --bun playwright install chromium`. To run the production checks from CI, install WebKit too, then run `bun run build` and `PLAYWRIGHT_PRODUCTION=1 bun run test:e2e`. Those checks exercise the built app in Chromium and mobile WebKit and verify offline access in Chromium.

This repo is **colocated Jujutsu + Git**. Prefer `jj` for day-to-day changes (`jj describe`, `jj new`). Push with `bun run push -- --bookmark main`. See [AGENTS.md](./AGENTS.md).

```bash
# first clone only — if you already have the git repo:
jj git init --colocate
```

### Page loading

Home loads the catalog. Opening a tool loads its shared controls and the requested page. Gary’s sheet prepares Play, HP, Roll and Status during idle time. Hover, keyboard focus and touch-down start loading the corresponding page. Rest, Gear and Bio wait for one of those signals or a direct visit. The service worker still caches every page for offline use.

Keep screen imports in `src/tools/gary-grapplesauce-combat/pages.ts` dynamic. The HP and Roll subpages share their parent’s code. Vite’s experimental [chunk import map](https://vite.dev/guide/features#chunk-import-map-optimization) lets a page change its filename without forcing new filenames for every file that imports it.

## Add another Cursor-generated tool

```bash
bun run new-tool -- <kebab-case-id>
```

Then edit `src/tools/<id>/Tool.tsx` and `meta.ts`. Full notes in [AGENTS.md](./AGENTS.md).

## Publish

Pages is already on for this repo. A push to `main` runs [Check](https://github.com/jvanderen1/table-tools/actions/workflows/ci.yml), then [Deploy GitHub Pages](https://github.com/jvanderen1/table-tools/actions/workflows/pages.yml), which publishes [the site](https://jvanderen1.github.io/table-tools/).

```bash
bun run push -- --bookmark main
```

That formats, runs the same lint, format, typecheck, and unit tests as Check, then pushes. A raw `jj git push` or `git push` is blocked locally when that check fails.

The Pages build sets `BASE_PATH` from the repository name (`/table-tools/`). A fork with another name picks that up from the workflow. For a custom domain at the site root, build with `BASE_PATH=/`.

## Configure optional sync

Builds without `VITE_FIREBASE_CONFIG` run locally with sync hidden. To enable sync for your deployment, create a Firebase web app, enable Google sign-in, authorize your site’s hostname and create a Cloud Firestore database. Deploy the owner-only rules with `firebase deploy --only firestore:rules --project <project-id>`. Repeat that command when changing [firestore.rules](./firestore.rules). The Pages workflow only deploys the web app.

Set `VITE_FIREBASE_CONFIG` to the Firebase web app’s public JSON configuration in your build environment. GitHub Actions reads it from the repository variable of the same name. This value ships to browsers. Keep admin credentials and service account keys out of it.

## Mirror on Cloudflare Pages (backup URL)

Optional second host, deployed from the same `main` pushes as a Worker with static assets (`wrangler.jsonc`). One-time setup in the Cloudflare dashboard:

1. **Workers & Pages → Create → Import a repository**, pick this repo.
2. Project name `table-tools` (must match `name` in `wrangler.jsonc`).
3. Build command `BASE_PATH=/ bun run build` (the site lives at the domain root there), deploy command `bun --bun wrangler deploy`, preview command left as the default. The lockfile is `bun.lock`, so the build image should use Bun 1.4.5.

The mirror has its own browser storage. Configure the same Firebase project and authorize the mirror’s hostname to share Gary’s save. You can also use **Backup → Save backup file** on one site and **Restore from file** on the other.

## Stack

Bun · Vite · React (with the React Compiler) · TypeScript · Tailwind · lucide-react · HashRouter (GitHub Pages friendly) · PWA (Workbox)

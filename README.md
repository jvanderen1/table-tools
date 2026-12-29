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

You can play without an account. On the device with your latest save, tap **Sign in** at the top of the screen, then **Sign in with Google**. Wait for **Synced** in **Device sync**, then sign in with the same Google account on your other device. On a phone, the sliders in the top right also open the menu for Settings and Backup.

If the installed app still shows the old header, reopen it while online and tap **Reload** when the update appears. Keep the app installed and save a backup before switching sites. Each site has its own local copy.

Gary’s combat sheet, gear, coins, biography, custom moves, playbooks, rolls, shared favorites, checkpoints and session recaps follow you. Each browser keeps its own tabs, preferences, undo history and API keys. Signing out stops sync and leaves your save on the device.

The bottom bar keeps Undo, Redo, History and the latest roll in reach. Tap the result to open or close the dice tray. To bring back pinned actions, turn on **Settings → Show Favorites**. Hiding Favorites preserves your pins.

For a different set of shortcuts on your phone, tap the star in the bottom bar, choose **Edit favorites** and turn on **Customize on this device**. The first time, the app copies your shared list. Turn the setting off to return to the shared list. The phone remembers both lists.

On a new device, sign in to load the cloud save. If you’ve already played on that device, save a copy with **Backup → Save backup file** first. Sync keeps changes made on just one side and merges edits to different sections, such as gear and HP.

When both devices change the same section, tap **Review** on a phone or **Conflict** on desktop to compare the two versions. HP and Moxie belong to the same combat sheet. Choose **Keep device** or **Keep cloud** for each conflict. The app saves both originals in **History → Saves** before applying your choices. If it can’t save both, sync pauses. History keeps the ten most recent checkpoints.

Open **Device sync** to check when the cloud last confirmed your sheet in this session. History saves sync separately. You can keep playing offline. Sync resumes when you reconnect. Restoring a backup pauses sync until you sign in again.

For a second screen, open [Table display](https://jvanderen1.github.io/table-tools/#/tools/gary-grapplesauce-combat/display) on the laptop after signing in. Use your phone to play. The display shows combat stats, turn availability, conditions, buffs and the latest roll. Exit returns to the last tab on that device.

Open **History → Sessions** to start tracking a game. End the session to save the totals. **History → Saves** lets you name a checkpoint, compare it with the current sheet and restore selected sections. Each account keeps up to ten checkpoints and ten finished recaps.

### Offline and data safety

- A service worker (`vite-plugin-pwa`, `vite.config.ts`) precaches the app, icons, and fonts, so once opened it loads with no connection. `src/UpdatePrompt.tsx` checks for a new version on launch, whenever the app comes back to the foreground, and every five minutes while it stays open. The timer stops in the background so a long session does not keep the radio awake. If you haven’t tapped anything yet it reloads straight into the new version; otherwise a “New version ready · Reload” banner waits for you, so a reload never lands mid-fight. Saved data survives either way.
- Fonts are self-hosted (`@fontsource-variable/*`), no Google Fonts call.
- Tool state lives in IndexedDB under `table-tools:*`. The first open copies anything still in `localStorage` and leaves those old keys in place. The app asks the browser to keep the origin (`navigator.storage.persist()`). If a write fails, a banner stays up until you reload. Open **Backup** to save a JSON file or copy the backup as text. Add the site to the Home Screen on iOS so Safari doesn’t clear it after a week unused.

**Restoring a backup**

Open **Backup → Restore from file** or paste the backup text. Compare **Now** with **Backup**, check the sections you want and tap **Restore selected**. Missing and unchecked sections stay as they are. Combat and Gear each bring their own Undo history. A file without that history clears the old steps for the section you replace.

The app saves one local recovery copy of the sections you replace. To reverse the last restore, open **Backup → Review recovery copy**. Save a separate file before restoring again. A restore requires IndexedDB. If the browser can’t save the entire selection and its recovery copy together, the restore stops. Device sync pauses until you sign in again.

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

Each production build checks the compressed JavaScript needed to open Play, the offline install size and the icons in that download. The limits live in `vite.config.ts`. To check them locally, run `bun run build`.

The first end-to-end run needs `bun --bun playwright install chromium`. To run the production checks from CI, install WebKit too, then run `bun run build` and `PLAYWRIGHT_PRODUCTION=1 bun run test:e2e`. Those checks exercise the built app in Chromium and mobile WebKit and verify offline access in Chromium.

The layout tests check tap targets, alignment and horizontal overflow from 320 to 1280 pixels wide. On Linux, a production build with `VITE_FIREBASE_CONFIG` also compares the sheet with the screenshots in `e2e/visuals`. If a comparison fails, download the `layout-review` artifact from the Check run. Compare the expected image, the new screenshot and the highlighted differences. For an intentional change, replace only the affected reference images with the reviewed screenshots and rerun the checks.

This repo uses colocated Jujutsu and Git. Use `jj describe` and `jj new` for day-to-day changes. [Publish](#publish) explains how to send a change for review.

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

`main` is protected. Push a feature bookmark and open a pull request against `main`. For example, to publish a change on `my-feature` for the first time, run

```bash
jj bookmark create my-feature -r @
bun run push -- --bookmark my-feature
```

The push script formats the code and runs lint, formatting checks, TypeScript and unit tests. Keep the branch up to date with `main` and wait for [Check](https://github.com/jvanderen1/table-tools/actions/workflows/ci.yml), including the browser tests, to pass before merging. The merge triggers [Deploy GitHub Pages](https://github.com/jvanderen1/table-tools/actions/workflows/pages.yml) to publish [the site](https://jvanderen1.github.io/table-tools/).

The Pages build sets `BASE_PATH` from the repository name (`/table-tools/`). A fork with another name picks that up from the workflow. For a custom domain at the site root, build with `BASE_PATH=/`.

## Configure optional sync

When a build lacks `VITE_FIREBASE_CONFIG`, Settings shows **Device only** and explains where to find Backup. To enable sync for your deployment, create a Firebase web app, enable Google sign-in, authorize your site’s hostname and create a Cloud Firestore database. Deploy the owner-only rules with `firebase deploy --only firestore:rules --project <project-id>`. Repeat that command when changing [firestore.rules](./firestore.rules). The Pages workflow only deploys the web app.

Set `VITE_FIREBASE_CONFIG` to the Firebase web app’s public JSON configuration in your build environment. GitHub Actions reads it from the repository variable of the same name. This value ships to browsers. Keep admin credentials and service account keys out of it.

## Mirror on Cloudflare Workers (backup URL)

The same pushes to `main` can deploy a second copy as a Worker with static assets (`wrangler.jsonc`). Start in the Cloudflare dashboard.

1. **Workers & Pages → Create → Import a repository**, pick this repo.
2. Project name `table-tools` (must match `name` in `wrangler.jsonc`).
3. Leave the build command empty. Set the deploy command to `npx wrangler deploy` and the preview command to `npx wrangler preview`. Wrangler builds the site at the domain root with `BASE_PATH=/ bun run build`. Adding a build command in the dashboard would build the site twice.
4. Set `VITE_FIREBASE_CONFIG` on the production build trigger in Cloudflare using the same public configuration as GitHub Pages. Vite reads this value at build time. Rebuild the Worker after changing it.
5. Add the mirror’s hostname to the authorized domains in Firebase Authentication. Check that **Sign in** opens **Device sync** and that **Sign in with Google** is available on both sites.

To move a save manually, use **Backup → Save backup file** on one site and **Restore from file** on the other.

## Stack

Bun · Vite · React (with the React Compiler) · TypeScript · Tailwind · lucide-react · HashRouter (GitHub Pages friendly) · PWA (Workbox)

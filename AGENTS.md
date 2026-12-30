# Agent guide for Gary Grapplesauce

This app is Gary’s phone-friendly D&D character sheet. Open it directly on Play or the last tab used on this device. Keep the read-only Table display available at `#/display`.

## Working on Gary

- Read [Gary’s character and rules notes](./src/gary/README.md). Update them when the rules change.
- `src/App.tsx` opens the sheet or Table display. Keep route handling and dynamic page imports in `src/gary/pages.ts`. Explicit links take priority over the saved tab. Preserve old `#/tools/gary-grapplesauce-combat` bookmarks.
- `src/gary/Tool.tsx` owns the active sheet. Keep it mounted across tabs. Put screens in `src/gary/screens/` and rules with their tests in `src/gary/rules/`.
- Use the [shared UI](./src/ui/README.md), short labels and large tap targets. Play must work without a login.
- Use `usePersistentState` for preferences and `useUndoableState` with `UndoBar` for changes the player might undo. Preserve `table-tools:gary-grapplesauce-combat:*` keys and the existing backup format so old saves still work.

## Version control

Prefer Jujutsu in colocated checkouts. Use `jj status`, `jj log`, `jj describe -m "..."` and `jj new`. Avoid Git commands that detach HEAD in a colocated checkout. Use the current feature branch in Git-only worktrees.

After a meaningful change, describe it and publish it without waiting to be asked. `main` requires an up-to-date pull request and a passing GitHub Actions `check` job. Push the feature bookmark with `bun run push -- --bookmark <name>`. In a Git-only worktree, run `bun scripts/pre-push-check.mjs --fix` before committing and pushing the feature branch. Both paths format, lint, typecheck and run unit tests. Follow the [publish instructions](./README.md#publish).

## No layout jumps

Tapping something must never move the thing being tapped, or the content around it. When a result, notice, or chip appears:

- reserve its space up front (fixed or min height slot with a quiet placeholder)
- fill a fixed grid of equal slots (overflow → a “+N more” slot), not by wrapping onto new lines; avoid sideways carousels for status the player needs at a glance
- keep buttons rendered and disable them instead of removing them
- use overlays (drawer, popover, toast) for transient messages
- give scrolling panels a fixed height and let only their list scroll

Opening a disclosure (accordion, tab switch, drawer) is fine; that’s navigation.

## Deploy

The hosted app uses React source in `src/`. Cursor `.canvas.tsx` copies stay local. Avoid unnecessary packages and hardcoded GitHub usernames in the app.

Merging into `main` publishes GitHub Pages under the repository path. The Cloudflare Worker builds separately at `/`. Check both bases when changing routes or assets. For a local production check, run `bun run build` followed by `bun run preview`.

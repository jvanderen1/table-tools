# Agent guide — adding a table tool

This repo hosts **multiple phone-friendly play aids** (combat trees, trackers, cheat sheets) on GitHub Pages.

Cursor canvases do **not** deploy here. Port interactive tools into React under `src/tools/<id>/`.

## Version control (Jujutsu)

This checkout is **colocated** `jj` + `git` (`.jj` next to `.git`). Prefer **`jj`** for feature work and fixes.

| Task                    | Command                         |
| ----------------------- | ------------------------------- |
| See state               | `jj status` / `jj log`          |
| Describe current change | `jj describe -m "..."`          |
| Start new work on top   | `jj new`                        |
| Fetch / push            | `jj git fetch` / `npm run push` |
| Bookmark (branch)       | `main` tracks `main@origin`     |

After finishing a meaningful change, **describe, move `main` to `@`, and `npm run push -- --bookmark main`** without waiting to be asked. That command formats, then runs the same lint, format, typecheck, and unit tests as GitHub Check, and pushes only if they pass. A Cursor hook blocks a raw `jj git push` or `git push` when that check fails. `jj git push` does not run Git hooks. Avoid mutating `git` commands that detach HEAD (`git commit`, `git checkout`, `git rebase`) — they fight colocated jj. Read-only `git` / `gh` is fine.

On this Mac, `jj` is `/opt/homebrew/bin/jj`.

## Add a new tool (fast path)

```bash
npm run new-tool -- my-character-combat
npm run dev
```

That scaffolds:

- `src/tools/<id>/meta.ts` — title, summary, tags
- `src/tools/<id>/Tool.tsx` — UI
- a registry entry in `src/tools/registry.ts`

Then implement `Tool.tsx`. Prefer:

- shared UI from `src/ui` (the design system is `src/ui/README.md`)
- `usePersistentState` for trackers (Moxie, spell slots, etc.); `useUndoableState` + `UndoBar` (`src/ui/History.tsx`) when mistakes should be one tap to undo
- short labels, big tap targets, no login
- a tool-local `README.md` with character/rules context so later agents can pick up cold (see `gary-grapplesauce-combat/README.md`)

## Conventions

| Piece            | Rule                                     |
| ---------------- | ---------------------------------------- |
| `id`             | kebab-case, stable URL slug              |
| Home card        | filled from `meta` only                  |
| Routing          | automatic via registry + `/#/tools/<id>` |
| Persistence keys | `table-tools:<tool-id>:<name>`           |

## No layout jumps

Tapping something must never move the thing being tapped, or the content around it. When a result, notice, or chip appears:

- reserve its space up front (fixed or min height slot with a quiet placeholder)
- fill a fixed grid of equal slots (overflow → a “+N more” slot), not by wrapping onto new lines; avoid sideways carousels for status the player needs at a glance
- keep buttons rendered and disable them instead of removing them
- use overlays (drawer, popover, toast) for transient messages
- give scrolling panels a fixed height and let only their list scroll

Opening a disclosure (accordion, tab switch, drawer) is fine; that’s navigation.

## Do not

- Put tools only in Cursor `.canvas.tsx` files — those stay local to Cursor
- Add npm packages unless needed for the tool
- Hardcode GitHub usernames in tool code

## Deploy

Push to `main`. GitHub Actions builds and publishes Pages.
Local check: `npm run build && npm run preview`

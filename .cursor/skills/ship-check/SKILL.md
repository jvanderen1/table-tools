---
name: ship-check
description: >-
  Run before describing a change, committing, or pushing table-tools. Matches
  the GitHub Check workflow (lint, Prettier, types, unit tests) so a push is
  not rejected. Use when finishing work, running jj describe, jj git push, or
  bun run push.
---

# Ship check

`jj git push` does not run Git hooks, so Husky would not see a Jujutsu push. The gate is `bun scripts/pre-push-check.mjs --fix`, which formats, then runs `bun run check` (lint, format check, `tsc -b`, unit tests).

Before `jj git push` or `bun run push`:

1. Run `bun scripts/pre-push-check.mjs --fix`.
2. If it fails, fix the reported errors. Include any files Prettier rewrote.
3. Push only after it exits 0. A Cursor hook also runs this check and blocks `jj git push` and `git push` when it fails.

End-to-end tests stay on GitHub Actions (`bun run test:e2e`). Run them locally when the change touches the UI.

Describe the change, move `main` to `@`, then push with `bun run push -- --bookmark main`.

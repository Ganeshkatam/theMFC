<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Git Commit Threshold

- When a completed task leaves **more than 5 changed files** in the working tree (`git status --short` count > 5), create a local commit automatically after relevant verification passes.
- When **5 or fewer files** are changed, leave changes uncommitted unless the user explicitly asks to commit.
- Explicit user instructions in the current turn (e.g., "do not commit" or "commit") always override this threshold.
- Stage only files belonging to the task (avoid sweeping unrelated pre-existing edits into the commit).
- Never push or deploy automatically; only commit locally unless explicitly requested.

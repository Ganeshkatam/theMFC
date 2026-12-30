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
- When committing, include all verified changes made in the working tree during the session — do not leave earlier verified agent edits uncommitted.
- After committing, run `git status --short` to confirm the working tree is clean. Only leave a file uncommitted if it contains secrets (`.env*`), temporary scratch output, unverified/failing code, or manual edits the user asked to keep separate — and ask the user explicitly when unsure.
- Never push or deploy automatically; only commit locally unless explicitly requested.

## Skill Usage

- Before planning, editing, debugging, or claiming completion, check the available skills list and read every applicable `SKILL.md` first — do not rely on memory or skip relevant skills.
- Typical mappings in this repository (non-exhaustive):
  - Client HTML/CSS/DOM/browser APIs, forms, caching, accessibility: `modern-web-guidance`
  - React/Next.js components, data fetching, re-renders, performance: `react-best-practices`
  - PostgreSQL schema, queries, indexes, timestamps, RLS: `supabase-postgres-best-practices` / `supabase`
  - Bugs, test failures, unexpected behavior: `systematic-debugging`
  - GSAP / scroll / timeline animations: relevant `gsap-*` skill
  - Final pass/done/commit claims: `verification-before-completion`
- After context compaction, re-read any relevant `SKILL.md` before acting on it.
- If a task has no matching skill, proceed normally without fabricating one.

## Responsive Design Standards

- Do not automatically convert desktop layouts into single-column mobile layouts.
- Preserve the original section composition wherever practical.
- Use horizontal scrolling, CSS Grid, controlled overflow, and adaptive positioning where appropriate.
- Keep important information visible without requiring excessive scrolling.
- Avoid tiny text, compressed buttons, and inaccessible touch targets.
- Maintain image proportions and visual hierarchy.
- Do not force every section to use the same mobile layout.
- Test UI changes at `360px`, `390px`, `430px`, `768px`, `1024px`, and desktop widths (e.g., `1440px`).
- Prevent unintended page-level horizontal overflow.
- Horizontal carousels must support touch, keyboard navigation, and accessible controls.
- Use content-aware breakpoints rather than blindly applying one breakpoint to every component.
- Preserve distinct visual identities across all homepage sections.
- **Acceptance criterion:** The mobile homepage must feel deliberately designed for mobile, not like a desktop website that has been vertically collapsed.

## Image Asset Standards

- Never implement cropped edge images on the website (such as positioning a photo partially off-screen with negative offsets to imitate a cutout peek).
- Always use clean, extracted full assets where the complete subject is visible on a transparent or matching background.
- If the required extracted full asset does not already exist in the repository, ask the user which image they want or request the extracted file instead of improvising with cropped or substitute imagery.

## Rider App Release Policy

- **Version-based releases only:** Create a GitHub Release for the Rider App only when explicitly requested and a new semantic version is intentionally cut (`versionName` bumped and `versionCode` incremented in `rider-app/app/build.gradle.kts`).
- **Never release on every rebuild:** Ordinary debug builds, bug-fix rebuilds, or local APK exports must **not** create, overwrite, or replace a GitHub Release or tag.
- **Tag & asset contract:** Use tag format `rider-v<MAJOR.MINOR.PATCH>` matching `versionName`, and attach the versioned APK named `MFCrider_v<MAJOR.MINOR.PATCH>.apk` (e.g., `MFCrider_v1.0.1.apk`). Never delete or overwrite an already-published version tag unless the user explicitly asks.
- **Zero-env update checker:** `GET /rider/app-version` reads the latest published `rider-vX.Y.Z` GitHub Release automatically. Do **not** introduce separate `RIDER_APP_*` environment variables for version tracking.
- **Explicit approval required:** Never push, tag, or publish a GitHub Release automatically.

## Local Server Policy

- **Never start or restart local servers:** Do not run `next dev`, `next start`, `npm run dev`, `npm run start`, API servers, or any background preview server daemon — even after builds or visual edits.
- **Verify without serving:** Use static/build checks (`npm test`, `tsc --noEmit`, `eslint`, `npm run build`) to verify changes instead of launching a local server.
- **Explicit override only:** Only start a local server if the user explicitly asks to start it in that specific turn.

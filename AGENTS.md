<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Group Buy Project Guidance

- Keep the App Router UI in `app/`, shared UI in `components/`, and domain logic in `lib/group-buy-domain.ts`. Use `lib/group-buy-data.ts` as the stable group-buy data API, with Firestore and Storage implementations in `lib/group-buy-data/`.
- Preserve TypeScript `strict` mode. Do not introduce `any`, privileged server credentials, or Firebase Admin SDK access in browser code.
- The only permitted Firebase project is `ai-deta-464d4`. Use the Firebase Emulator for tests; never use production data for routine validation.
- Enforce ownership, registration deadlines, order-token privacy, and order-number uniqueness in Firestore Security Rules and atomic writes, not only in UI code.
- Keep user-facing text in Traditional Chinese using Taiwanese terminology. Preserve Asia/Taipei time display and integer New Taiwan dollar calculations.
- Never read, print, commit, or copy `.env.local` or service-account credentials. Do not commit, push, open a PR, merge, or deploy unless the user explicitly authorizes that specific action.
- Before claiming a check passed, run it and report its actual result. Distinguish files created, tests written, tests run, and tests passed.
- Read the installed Next.js guide under `node_modules/next/dist/docs/` before changing Next.js APIs or configuration.
- Prefer focused tests for the changed behavior. Run `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:rules`, `npm run test:e2e`, and `npm run build` when applicable.
- On Windows PowerShell, call `npm.cmd run <script>`, because the default execution policy blocks `npm.ps1`. When a permission prompt or policy denies a command, do not retry it through another shell, wrapper, or direct script path. Report it as not run and continue with what can be checked by reading.
- Use `npm run verify:environment` before launching local services and `npm run verify:group-buy` for the isolated Rules, integration, and browser suites. Browser tests set the explicit demo project and emulator mode. Keep the production project restriction in place.
- Run Rules tests alongside both the Firestore and Storage Emulators. Storage test fixtures use the named emulator database, and production Storage cross-service authorization must be checked against Firebase's default-database restriction before deployment.
- Use `npm run verify:ac` to check the 13-story/84-criterion accounting, `npm run verify:agents` for static Agent and Skill configuration checks, and `npm run verify:refactor` for the focused product/CSV regression. Update the actual criterion evidence in `docs/acceptance-matrix.md` after execution.
- For the final preflight, run `npm run verify:acceptance`. Use `npm run verify:capture -- <configured-command>` for shareable summaries without full bearer IDs. Never claim VS Code runtime activation or remote CI success from local static checks.

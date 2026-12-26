# Group Buy Project Instructions

## Architecture and implementation

- Use TypeScript with strict mode and the Next.js App Router.
- Keep routes and UI in `app/`, reusable UI in `components/`, and domain rules in `lib/group-buy-domain.ts`. Import group-buy operations from `lib/group-buy-data.ts`; implement Firebase operations in the corresponding module under `lib/group-buy-data/`.
- Use only the Firebase Client SDK for browser-safe operations. Keep any future Admin SDK usage in server-only code.
- User-facing UI text must be Traditional Chinese using Taiwanese terminology. Display times in Asia/Taipei and monetary values as integer New Taiwan dollars.

## Group-buy business and security rules

- Group states are draft, open, closed, and ordered. Published product/variant prices and deadlines are immutable; a closed group cannot reopen.
- The trusted Firestore Rules `request.time` is authoritative for deadline checks. Reject order creation, updates, and cancellation at or after the deadline.
- Organizers may access only groups they own. Public pages must not expose organizer UIDs, member contact information, private orders, or bearer tokens.
- A member order token is a random 128-bit bearer credential. A human-readable order number is not an access credential.
- Validate product prices, quantities, totals, order versions, CSV import ownership, and draft status at the data-access and Firestore Rules boundaries.
- Keep group/public mirrors and order/order-item writes atomic where the workflow requires consistency.

## Firebase and secret handling

- Use Firebase project `ai-deta-464d4` only. Never select `try-1-94e52` or create another project.
- Use Firebase Emulators and uniquely tagged test data. Never use live production data for routine tests.
- Use `npm run verify:group-buy` to execute Rules, integration and Playwright against `demo-group-buy`, with explicit localhost Auth/Firestore/Storage configuration. Never use production for browser test writes.
- Do not read, print, copy, or commit `.env.local`, service-account credentials, or private keys. Never place privileged credentials in `NEXT_PUBLIC_` variables.
- Cleanup must verify both test-record ownership and the current test-run identifier before deleting data.

## Validation and delivery

- Prefer focused Vitest tests for domain/CSV behavior, Firestore Rules tests for authorization/deadlines, and Playwright for browser flows.
- Run and report the applicable `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:rules`, `npm run test:e2e`, and `npm run build` checks.
- On Windows PowerShell, call `npm.cmd run <script>`, because the default execution policy blocks `npm.ps1`. When a permission prompt or policy denies a command, do not retry it through another shell, wrapper, or direct script path. Report it as not run and continue with what can be checked by reading.
- Use `npm run verify:ac`, `npm run verify:agents`, `npm run verify:refactor` and `npm run verify:environment` for the respective reproducible checks. Maintain the actual results in `docs/acceptance-matrix.md` and `docs/current-acceptance.md`. Use the redacted verification summaries for CI artifacts.
- Do not describe a workflow file as a passed CI run, an unexecuted test as passing, a build as a deployment, or an AI review as a human PR approval.
- Do not commit, push, create or merge a PR, deploy, perform destructive data operations, or make major dependency/framework upgrades without explicit authorization.
- Before changing Next.js APIs or configuration, read the matching guide under `node_modules/next/dist/docs/`.

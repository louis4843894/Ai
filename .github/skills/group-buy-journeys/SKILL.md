---
name: group-buy-journeys
description: Exercise group-buy Playwright journeys across roles, with order persistence, deadline, CSV rollback and isolated data assertions.
---

# Group-buy journeys

Read `docs/acceptance-matrix.md`, `playwright.config.ts`, `lib/firebase.ts`, `tests/e2e/organizer-fixture.ts`, `tests/e2e/group-buy-lifecycle.spec.ts` and related test files. Add or edit tests only within the authorized scope.

1. Match missing AC outcomes with browser assertions. Use independent synthetic data, accessible locators and unique run identifiers. Cases must run independently.
2. Run `npm run verify:environment`. Confirm the browser, server, fixtures and cleanup operations target the same local Auth, Firestore and Storage emulators for `demo-group-buy`. Do not write until isolation is confirmed.
3. In separate browser contexts, have the organizer create a draft, add products and publish. Place a guest order through the public page. Check quantities and integer totals on both sides. Reload and verify edits, cancellation, export, closure and progress as required.
4. Check ownership separately from member bearer authorization. Confirm missing or incorrect credentials fail without changes. Keep real and synthetic bearer links out of logs, screenshots, traces, CSVs and reports.
5. Verify deadline behavior, long-open pages, retries and concurrency. Use deterministic time controls and document when domain or Rules evidence covers a boundary the browser cannot reproduce.
6. Check valid CSV imports through readback. For mixed-invalid input or save failures, compare contents and counts before and after. Check exported values and form retry behavior.
7. Run `npm run verify:group-buy`. Compare failures to `tests/rules/firestore.rules.test.ts` and `tests/integration/firestore.integration.test.ts`. Rerun affected cases and the full suite after fixes. Clean up only records owned by this run. Keep HTTP smoke evidence distinct from browser behavior.

Return AC, setup, action, expected and actual outcomes, command, exit code, retries, cleanup and evidence paths in Taiwanese Traditional Chinese. Identify which requests used test routing, real emulators or mocks.

## Example

Verify a guest edits the order and the organizer sees the same totals after reload.

## Pass and failure

Pass when: `npm run verify:group-buy` exits 0 and the organizer and guest see the same totals after reload.

On failure: keep the failing step, trace and command; rerun only after identifying the cause.

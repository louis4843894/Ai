---
name: qa-workflow
description: Maps group-buy acceptance criteria to focused unit, emulator, integration, and browser validation, then records exact evidence.
---

# QA Workflow

## Use when

Validating a group-buy feature, planning regression coverage, or preparing evidence for a course acceptance review.

## Workflow

1. Identify the affected US/AC from the User Story v1.1 source and the acceptance matrix.
2. Choose the narrowest meaningful layer:
   - Vitest for domain calculations, Taiwan date parsing, CSV validation/export, and normalization.
   - Firebase Emulator for ownership, rules, deadlines, order writes, and atomicity.
   - Playwright for user-visible navigation, native form validation, and end-to-end workflows.
3. Keep test accounts and records isolated; tag generated data with the test-run identifier.
4. Add substantive positive and negative assertions, especially for owner/member isolation, deadline equality, stale order versions, retry behavior, totals, CSV rollback, and persistence.
5. Run the exact configured command, preserve the actual result, and label not-run checks explicitly.
6. Cleanup only records whose owner and test-run identifier both match.

## Commands

Run `npm run test:unit`; run Rules tests through the Firebase Emulator; run `npm run test:e2e` for browser tests. Use `npm run lint`, `npm run typecheck`, and `npm run build` for applicable regression checks.

Run `npm run verify:environment` before starting services. Use `npm run verify:group-buy` for all isolated Rules, integration and browser suites, and `npm run verify:acceptance` for the complete automated preflight. A failing command is a failing check. Keep suite results and AC-level evidence distinct.

For a system regression, use the full preflight command and record each stage independently. If one stage blocks the chained command, run independent remaining checks so their actual outcomes are available. Record file count, case count, pass/fail/skip, duration, exit code and commit for every applicable suite; `npm run verify:capture -- verify:group-buy` saves a sanitized summary.

## Safety

Use the configured emulator/demo project for tests; never use live production data or `.env.local` values in test output. Do not modify tests to weaken requirements.

## Result format

Record `AC`, test file/case, assertions, command, status (`written`, `executed`, `passed`, `failed`, `blocked`), and remaining manual/remote verification.

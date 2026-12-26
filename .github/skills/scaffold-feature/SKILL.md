---
name: scaffold-feature
description: Adds a group-buy feature using the repository's App Router, domain, Firebase data-access, and test boundaries.
---

# Scaffold Feature

## Use when

Adding or extending an organizer, member, or public group-buy workflow.

## Workflow

1. Identify the target US/AC, current route, domain rules, and existing data-access helper before editing.
2. Keep page-level code in `app/`, shared UI in `components/`, pure business rules in `lib/group-buy-domain.ts`, and Firestore/Storage implementations in `lib/group-buy-data/`. Keep `lib/group-buy-data.ts` as the public facade.
3. Validate input at the UI boundary for helpful feedback and again at the data-access/Firestore Rules boundary for trust.
4. Preserve private order data, organizer ownership, request-time deadlines, integer pricing, atomic mirror/order writes, and stale-version protection.
5. Add a focused regression test in the existing Vitest, Rules, or Playwright suite.
6. Run targeted checks, then the relevant regression set; report actual results.

## Project constraints

- TypeScript strict mode; do not add `any`.
- User-facing strings use Traditional Chinese and Taiwanese terminology.
- Firebase project `ai-deta-464d4` only. Use emulators for tests.
- Never expose Admin SDK credentials to browser code or `NEXT_PUBLIC_` variables.
- Respect current authorization for Git operations. Do not deploy or upgrade major versions without explicit approval.

## Completion evidence

List changed routes/domain/data/rules/tests, mapped AC, commands and results, and any manual or remote verification still required.

## Preconditions and commands

Read `docs/user-story-v1.1.md`, `docs/acceptance-matrix.md`, `AGENTS.md` and the existing implementation. Run `npm run typecheck`, `npm run test:unit`, `npm run verify:environment` and `npm run verify:group-buy` when behavior spans data access or the browser. If an emulator check is blocked, keep its status and reason explicit. A feature satisfies acceptance only when its actual behavior and associated AC assertions are verified.

## Example

Map a proposed US-13 improvement onto the existing architecture and tests before editing.

## Pass and failure

Pass when: the new behavior is covered by a focused test and the affected suites exit 0.

On failure: report the unmet criterion or blocked check; do not mark the feature complete.

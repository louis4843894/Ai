---
name: pr-preflight
description: Checks group-buy requirement traceability, local quality gates, security boundaries, and PR evidence without creating or merging a PR.
---

# PR Preflight

## Use when

Preparing a local change for human review or checking whether a proposed PR has sufficient evidence.

## Workflow

1. Inspect branch, worktree status, and the change summary without discarding user edits.
2. Map changed behavior to US/AC and ensure the acceptance matrix identifies actual implementation and test evidence.
3. Run applicable lint, TypeScript, unit, emulator Rules, Playwright, and production build checks. Do not call unrun checks passing.
4. Review owner/member isolation, bearer-token handling, server-time deadlines, CSV formula safety/atomicity, secrets, and dependency audit.
5. Check the CI workflow, PR template, and unresolved human/group/teacher review items.
6. Return a readiness report and exact follow-up commands for the human.

## Safety

This skill covers local checks. Handle authorized remote actions separately through `pr-four-gates`. Never approve on a person's behalf, merge or deploy during preflight. Never expose `.env.local` or service-account credentials. Use only `demo-group-buy` with local emulators for tests. Never test against `ai-deta-464d4`.

## Result format

Report each gate as `passed locally`, `failed`, `not run`, `remote CI pending`, or `human review pending`. Distinguish AI recommendations from actual human PR approval.

## Preconditions and commands

Read `docs/acceptance-matrix.md`, `.github/workflows/ci.yml`, `.github/pull_request_template.md` and `package-lock.json` on the authorized branch. Run `git status --short --branch`, `git diff --check`, `git diff --cached --check`, and `npm run verify:acceptance`. Reconcile `npm run verify:ac` with the test output. If access or setup fails, identify the affected gate and continue independent local checks. Collect the current Actions result through the four-gates skill when remote evidence is available.

## Example

Check the current feature branch locally and list any unverified remote gates.

## Pass and failure

Pass when: the full preflight exits 0 on a clean tree and no secret or generated file is staged.

On failure: list the failed command and leave the branch unpushed.

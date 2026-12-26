---
name: refactor-decision
description: Assess and execute authorized R1–R4 group-buy refactoring in small batches with baseline, regression and rollback evidence.
---

# Refactoring decisions

Start with the [historical assessment](references/原評估對照.md), the latest decision in `docs/refactor-decision.md`, `ARCHITECTURE.md` and relevant source and test files. Use this workflow for scoped refactoring. Record the teacher confirmation already provided for R1–R4. Keep historical pending decisions separate from the current authorization.

1. Trace one real workflow through routes, domain, public facade, data modules and rules. Identify the current problem, affected functions, business impact, alternatives, cost and risk. Keep separate proposals such as CSV chunking outside the approved scope. Review atomicity and failure behavior before changing boundaries.
2. Review R3, R4, R2 and R1 in the original order. Verify completed work before considering further edits. Preserve local changes and record a recoverable baseline, the relevant file sizes, module dependencies, API and tests.
3. For each approved batch compare the same inputs, UI behavior, errors, transaction boundaries and persisted data. Run `git diff --check`, `npm run typecheck`, `npm run verify:refactor`, `npm run verify:ac`, `npm run verify:environment` and `npm run verify:group-buy` as applicable. Record unavailable layers separately and stop expanding the batch on a behavior change. Keep bug fixes separate.
4. Review `git diff <baseline> <result> -- app components lib`. Record exact revisions, costs, implementation changes, evidence, limitations and rollback by targeted revert considering later changes. Do not execute a rollback or change production data without authorization.
5. Preserve supplied human decisions. Leave unknown dates, participant names, comments and observation rounds for real participants. The user skipped classroom PR peer review.

Return findings, tradeoffs, team decisions, actual observations, teacher confirmation and before/after evidence in Taiwanese Traditional Chinese. Distinguish manual procedure execution from IDE invocation.

## Example

Trace R2 caller imports through unchanged exports and compare order retry behavior across the refactor.

## Pass and failure

Pass when: each batch has a baseline, the same cases before and after, and a recorded human decision.

On failure: stop the batch, record the behavior change, and leave unknown human decisions blank.

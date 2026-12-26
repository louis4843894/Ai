---
name: ac-evidence-map
description: Trace group-buy acceptance criteria to real implementation and assertions, identify missing outcomes, and reconcile acceptance gaps.
---

# Acceptance evidence map

Read `docs/user-story-v1.1.md`, `docs/acceptance-matrix.md`, `docs/current-acceptance.md`, relevant issues, code, test assertions, and current run evidence. Use this for requirement verification, never as authority to redefine criteria or deploy changes.

1. Use the story and criterion together as the key. Check all 13 stories and 84 criteria for omissions, duplicates, unexpected keys, and conflicting sources. Preserve original numbering.
2. Compare role, purpose, Given/When/Then, normal flow, exceptions and boundaries. Identify the exact UI result, data change, denial, or absence of side effects required by each Then.
3. Trace each criterion through routes, domain, data access, rules, and tests. Check for circular assertions, swallowed errors, skipped tests, or mocks replacing the result being verified. Identify what each separate test proves.
4. For FAIL, BLOCKED, NOT RUN or PENDING REVIEW, identify the missing outcome. Apply only authorized corrections, then collect fresh evidence. Read `docs/manual-acceptance.md` for real Google sign-in, image compatibility and deadline evidence limits. Do not treat the existence of a manual procedure as proof.
5. Assign one status per AC. Use N/A only for an explicitly excluded case, FAIL for a proven violation, and PASS only with evidence of all required outcomes. Otherwise describe the blocker, unexecuted check, or pending review. Keep current and historical results separate.
6. Run `npm run verify:ac`. Resolve discrepancies at the source. The script checks matrix accounting and references only.

Report in Taiwanese Traditional Chinese. Preserve original files and user edits. Record AC, source, implementation, test file and assertion, automatic coverage, local/CI/manual evidence, commit, status and next action. Sum all six statuses and compute PASS divided by applicable criteria, leaving an empty denominator undefined. Omit credentials, private data and bearer links.

## Example

Reconcile US-01 AC01 and US-03 AC01 against the latest emulator results and list the specific missing production evidence.

## Pass and failure

Pass when: all 84 criteria appear once, `npm run verify:ac` exits 0, and every PASS cites an assertion or a human record.

On failure: keep the lower status, name the missing outcome, and do not edit the criterion.

---
name: acceptance-reconcile
description: Synchronize group-buy acceptance reports, AC counts and the interactive checklist with observed local and GitHub evidence.
---

# Reconcile acceptance documents

Use for acceptance evidence maintenance. Read `docs/current-acceptance.md`, `docs/acceptance-matrix.md`, `docs/demo-guide.md`, raw local summaries, applicable CI artifacts and the original checklist. Do not edit a checklist whose source or backup cannot be identified.

1. Run `npm run verify:capture -- verify:acceptance` and reconcile it with `npm run verify:delivery -- reports --aggregate`. For separate CI artifacts omit `--aggregate` and use the downloaded directory. Keep commits, working changes, dates, commands, exit codes, runtime and production evidence separate.
2. Compare actual file and case counts for unit, rules, integration and browser suites. Exclude helpers, retries and generated artifacts. Match stories and AC by composite key. Document discrepancies, blocked work and remaining evidence. Do not infer AC counts from test totals.
3. Run `npm run verify:agents`. Compare the actual Agent and Skill list with the guide, distinguishing file checks from discovery, invocation and output review.
4. Back up the original HTML before updating. Preserve checkbox IDs, saved notes, embedded entries and all original values. Use `node scripts/update-checklist.mjs <html-path> <full-sha> <pr> <run>` only with a verified revision and run.
5. Run `node scripts/check-handbook.mjs <html-path> <backup-path>`. Verify persistence, filters, progress and export/reopen in an isolated browser. Check the PDF for all criteria, notes, wrapping and clipping. Distinguish browser preview, generated PDF and physical printing. If data changed unexpectedly, preserve both versions, identify affected IDs and stop publishing the result.
6. Use actual role journeys and evidence during rehearsal. Leave personal contributions, classroom observations and teacher comments to participants.

Return the changed paths, suite counts, evidence mismatches, failed checks and unresolved steps in Taiwanese Traditional Chinese. Keep private records local and omit credentials and management links.

## Example

Compare the latest PR summaries with the acceptance matrix and verify that the checklist still preserves the original 178 fields.

## Pass and failure

Pass when: `npm run verify:delivery` matches the reports and the handbook check reports every checkbox and note preserved.

On failure: keep both versions, list the differing IDs, and stop before replacing the file.

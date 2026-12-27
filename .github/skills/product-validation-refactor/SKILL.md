---
name: product-validation-refactor
description: Compare R3 manual product saves, CSV preview and atomic imports against the shared domain validation and their historical revisions.
---

# R3 product validation

Read the [historical assessment](../refactor-decision/references/原評估對照.md), `docs/refactor-decision.md` and `docs/user-story-v1.1.md`. Teacher confirmation for R1–R4 is already recorded. Verify the current shared helpers before proposing any further extraction. Do not repeat completed changes or broaden the approved scope.

1. Locate `parseProductCsv`, `saveProduct`, `importDraftProducts` and `isValidPrice` in `lib/csv-import.ts`, `lib/group-buy-data/products.ts` and `lib/group-buy-domain.ts`. Map callers, field types, normalization, validation order, errors, writes and source AC.
2. Compare equivalent inputs through all three routes. Cover blank values, trimming, zero, negatives, decimals, unsafe integers, names, duplicate variants and named boundaries. Preserve CSV-specific BOM, quoting, commas, empty rows, source line numbers, missing fields and whole-batch failures. Do not invent upper limits.
3. Run `npm run verify:refactor` for current domain and CSV cases. Run `npm run verify:environment`, then `npm run verify:r3-history` for in-memory Git revisions under the same current emulator rules. Describe the actual compared cases and any missing historical UI or rule evidence. Missing revisions block only the affected comparison.
4. Keep shared validation pure. Keep parsing, UI messages, permissions, draft status, conflict detection, transactions and atomicity at their existing boundaries. For approved edits, migrate one caller at a time and compare equal inputs before and after. Record bug fixes separately.
5. Run `npm run verify:group-buy` to verify persistence, failure with zero writes and browser workflows. Stop expanding a change if behavior diverges. Preserve current edits and record the discrepancy.

Return a Taiwanese Traditional Chinese comparison by case, revision, observed result, command, report location and remaining gap. Use isolated data only, omit credentials and bearer URLs, and avoid claiming historical evidence from a current run.

## Example

Compare blank and negative prices in both R3 revisions and confirm that a failed import leaves the product set unchanged.

## Pass and failure

Pass when: the same inputs give the same results before and after in all three product paths.

On failure: report the differing input and stop the refactoring batch.

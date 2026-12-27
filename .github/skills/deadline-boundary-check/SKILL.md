---
name: deadline-boundary-check
description: Verify group-buy deadline comparisons in domain, UI, transactions and Firestore rules including exact equality and Taiwan time conversion.
---

# Deadline boundary verification

Read BR02 and US-10 in `docs/user-story-v1.1.md`, `lib/group-buy-domain.ts`, the order data functions, `firestore.rules`, and deadline tests. Use deterministic domain inputs at minus one second, minus one millisecond, equality, plus one millisecond and plus one second; include Taiwan midnight, month and year transitions.

Run `npm run test:unit`, then `npm run verify:environment` and `npm run verify:group-buy`. Inspect actual server-rule write assertions for create/update/cancel and stale or concurrent requests. The test-only Firestore path evaluates the checked-in comparison with `serverTimestamp()` as the same-write reference for `request.time`. Verify the result for ±1 second, ±1 millisecond and equality. Report this comparison separately from the full order writes before and after the deadline.

Output AC, test environment, deterministic input, expected result, actual assertion/result, command exit code and unresolved evidence. Example: audit US-10 AC01 while preserving the original server-time requirement.

## Pass and failure

Pass when: one millisecond before is accepted, and equality and later are rejected in both domain and Rules.

On failure: report the failing offset and layer; do not adjust the clock or the comparison to pass.

---
name: deadline-boundary-check
description: Verify group-buy deadline comparisons in domain, UI, transactions and Firestore rules including exact equality and Taiwan time conversion.
---

# Deadline boundary verification

Read BR02 and US-10 in `docs/user-story-v1.1.md`, `lib/group-buy-domain.ts`, the order data functions, `firestore.rules`, and deadline tests. Use deterministic domain inputs at minus one second, minus one millisecond, equality, plus one millisecond and plus one second; include Taiwan midnight, month and year transitions.

Run `npm run test:unit`, then `npm run verify:environment` and `npm run verify:group-buy`. Inspect actual server-rule write assertions for create/update/cancel and stale or concurrent requests. Use `request.time < deadline` as the required rule; a client clock is not a trusted server clock. Do not alter rules or retry randomly to manufacture equality. If the official emulator API cannot set request time, record the exact equality gap and separately report expression inspection, domain equality and real before/after rule execution.

Output AC, test environment, deterministic input, expected result, actual assertion/result, command exit code and unresolved evidence. Example: audit US-10 AC01 while preserving the original server-time requirement.

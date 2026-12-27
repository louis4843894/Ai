---
name: auth-flow-verification
description: Verify group-buy organizer login, Google popup cancellation, profile persistence, logout, and protected routes with isolated authentication tests.
---

# Authentication flow verification

Read `app/page.tsx`, `components/auth-provider.tsx`, `lib/firebase.ts`, and `tests/e2e/auth.spec.ts`. Map the flow to US-01 in `docs/user-story-v1.1.md`.

1. Run `npm run verify:environment`, then `npm run verify:group-buy` for the isolated browser and authorization results.
2. Check the Auth emulator provider, popup cancellation/retry, failed local credential exchange, successful profile creation/readback, reload, logout, and access to a protected route after sign-out. Inspect assertions rather than counting test names.
3. If a real Google account is required, use the manual procedure in [manual acceptance](../../../docs/manual-acceptance.md). The user performs the account interaction. Do not collect passwords, tokens, cookies, or verification codes; obtain specific authorization before a production write.

Output AC, environment, version, scenario, expected and observed result, exit code, sanitized evidence and status. A failed login or missing production evidence remains unresolved. Example: verify US-01 AC01 and AC04, including popup retry and reload.

## Pass and failure

Pass when: sign-in, cancellation, reload, sign-out and route protection match US-01 in the emulator.

On failure: record the error code and step without credentials, and keep live sign-in as a separate human check.

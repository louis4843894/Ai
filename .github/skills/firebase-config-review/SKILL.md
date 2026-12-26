---
name: firebase-config-review
description: Review group-buy Auth, named Firestore, Storage, and emulator configuration for compatibility before testing or proposing deployment changes.
---

# Firebase configuration review

Use when authentication, image access, rules, or emulator behavior differs between environments. Read `firebase.json`, `.firebaserc`, `lib/firebase.ts`, `docs/firebase-web.example`, `firestore.rules`, `storage.rules`, and `playwright.config.ts`. Use only the checked-in example variable names and documented configuration; never inspect `.env.local` or privileged credentials.

1. Confirm the configured project, database ID, edition, storage bucket variable, provider, and localhost emulator endpoints. Record configured and independently verified facts separately.
2. Run `npm run verify:environment` and `npm run verify:group-buy` against `demo-group-buy`. Investigate startup failures before rerunning. Never use the production project for test writes.
3. When the real site cannot sign in, shows no collections, or rejects orders, run `npm run verify:firebase-live`. It is read-only, prints no configuration values, and exits 1 while a provider is disabled or the deployed Firestore rules are outdated. Remind the user that the Console must show the `group-buy` database and that emulator tests never create production collections.
4. Check the [Storage rules cross-service restrictions](https://firebase.google.com/docs/storage/security/rules-conditions) and [Auth authorized domains](https://firebase.google.com/docs/auth/faq-and-troubleshooting). A passing named-database emulator test is insufficient evidence of deployed Storage compatibility.
5. If a deployed fact needs Console access, list the exact settings for the user to inspect. A database migration, permissions mirror, or trusted upload service requires a separate architecture decision; preserve the existing security model until authorized.

Output a table of setting, expected value, observed evidence, environment, mismatch, and next action. Include command exit codes and missing evidence in `docs/current-acceptance.md`. Example: review the named database and Storage rules for US-03 AC01.

## Pass and failure

Pass when: every configured value matches the repository or is listed as an unverified live setting.

On failure: list the mismatch and its effect; do not change live Firebase settings.

---
name: image-upload-verification
description: Verify product image validation, owner-only draft uploads, persistence, replacement, cleanup and public display without production writes.
---

# Image upload verification

Read `storage.rules`, `firebase.json`, `lib/group-buy-data.ts`, `app/groups/[groupId]/page.tsx`, `tests/rules/storage.rules.test.ts`, and `tests/e2e/group-buy-lifecycle.spec.ts`. Check actual image code via imports if it has moved.

1. Run `npm run verify:environment` and `npm run verify:group-buy`. Use only synthetic images in the configured demo project.
2. Inspect tests for valid JPEG/PNG/WebP metadata, zero/oversize/invalid files, unauthorized read/write/delete, reload, image replacement, upload or save failure cleanup, and public display. For each missing case add a focused test with readback or no-write assertions.
3. Review the official default-database cross-service restriction with `firebase-config-review`. Do not weaken authorization or change production database architecture to obtain a pass.
4. Record failures separately and preserve sanitized evidence. Use the manual acceptance procedure for any real-environment compatibility gap.

Output a table by scenario including AC, file, actual assertion, result, environment, and unresolved evidence. Example: verify that a failed product save removes only the newly uploaded image.

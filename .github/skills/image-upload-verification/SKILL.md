---
name: image-upload-verification
description: Verify product image validation, owner-only draft uploads, persistence, replacement, cleanup and public display without production writes.
---

# Image upload verification

Photos are shrunk in the browser and stored in the product document; the app does not call Cloud Storage. Read `lib/product-image.ts`, `lib/group-buy-data/products.ts`, `firestore.rules`, `app/groups/[groupId]/page.tsx`, `tests/rules/firestore.rules.test.ts`, `tests/integration/group-buy-data.integration.test.ts`, and the image cases under `tests/e2e/`. Check actual image code via imports if it has moved.

1. Run `npm run verify:environment` and `npm run verify:group-buy`. Use only synthetic images in the configured demo project.
2. Inspect tests for valid JPEG/PNG/WebP metadata, zero/oversize/invalid files, unauthorized read/write/delete, reload, image replacement, image removal, preserved form values after a failed save, and public display. Verify actual dimensions and pixels. When authorized, add focused readback or no-write assertions for missing cases.
3. Read the image decision in `docs/manual-acceptance.md` before proposing another storage design. Do not weaken authorization to obtain a pass.
4. Record failures separately and preserve sanitized evidence. Use the manual acceptance procedure for any real-environment compatibility gap.

Output a table by scenario including AC, file, actual assertion, result, environment, and unresolved evidence. Example: verify that a failed product save keeps the previous image and every filled field.

## Pass and failure

Pass when: valid photos survive reload, replacement and publication, and invalid, oversized or unauthorized writes change nothing.

On failure: report the scenario and layer; do not loosen the size, format or ownership checks.

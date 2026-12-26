---
name: firestore-rules
description: Authors and validates Firestore Security Rules for group ownership, public/private data separation, deadlines, and atomic group-buy writes.
---

# Firestore Rules

## Use when

Creating or changing `firestore.rules`, adding a Firestore collection, or modifying data-access authorization.

## Workflow

1. Trace the data model and matching Firebase Client SDK writes from `lib/group-buy-data.ts` through `lib/group-buy-data/`.
2. Default to deny. Require organizer ownership for private group reads/writes; expose only approved public mirrors and published products.
3. Enforce server-time deadline checks with `request.time`, immutable owner/creation fields, valid shapes, integer amounts, version increments, and transaction/batch relationships.
4. Treat member order tokens as secrets and order numbers as non-credentials. Deny reservation reads and public listing of private orders. Preserve access to the specific order through its valid bearer link.
5. Add Rules tests for both allowed and denied behavior, including another organizer/member, missing or mismatched tokens, deadline equality/expiry, and writes missing required atomic companion records.
6. Run `tests/rules` with the local Firestore and Storage emulators and record exact results.

## Safety

Never deploy rules or inspect/mutate live data without explicit authorization. Use project `ai-deta-464d4` only for actual Firebase operations; tests should use the configured emulator/demo project. Do not expose credentials or weaken existing restrictions to pass a test.

## Review output

Summarize affected paths, matched operations, allowed/denied cases, emulator command/result, and any unverified production deployment state.

## Preconditions and commands

Use the current Rules and matching data-access functions as inputs. Run `npm run verify:environment` and then `npm run verify:group-buy`. To isolate just Rules and integration, run `npx firebase emulators:exec --project demo-group-buy --only firestore,storage "npm run test:rules && npm run test:integration"`. The Storage suite uses the named emulator database. Check the official default-database limitation separately for production cross-service Rules.

For role-permission checks, cover owner A, owner B, authenticated non-owner, guest without a bearer token, guest with a valid bearer token, and published versus draft data. Assert denied writes leave documents unchanged and public reads contain only approved fields. Preserve the existing bearer authorization semantics.

## Exception handling and acceptance

If the Emulator cannot start, record the actual environment error and which cases did not execute. Verify intended writes with readback and denied writes with unchanged state. Treat any failing or skipped required case as unresolved.

## Example

Verify that a second organizer cannot update a private draft or list its orders.

## Pass and failure

Pass when: allowed and denied cases both pass, including owner, other organizer and guest.

On failure: report the operation, actor and expected decision; do not widen a rule to make a test pass.

---
name: acceptance-demo
description: Prepare a reproducible Taiwanese Traditional Chinese group-buy acceptance demonstration and oral examination using actual implementation and test evidence.
---

# Acceptance Demo

## Purpose and trigger conditions

Use for the final course acceptance rehearsal or when a teammate needs to demonstrate their assigned flow.

## Required inputs and preconditions

Read `docs/demo-guide.md`, `docs/acceptance-matrix.md` and `docs/current-acceptance.md`. Verify the intended commit and available runtime evidence before rehearsing. Use an isolated Emulator session and synthetic identities.

## Workflow steps and commands

1. Run `npm run verify:environment`, `npm run verify:ac`, and `npm run verify:agents`.
2. Run `npm run verify:group-buy` for the end-to-end journey. For a manual browser demonstration, start `npx firebase emulators:start --project demo-group-buy --only auth,firestore,storage` and use the explicit emulator browser environment from `playwright.config.ts`.
3. Open the demo guide in order. Rehearse organizer and guest flows, export, deadline, CI review, and refactoring evidence. For GitHub checks use authenticated `gh pr checks` and `gh run view` when available.
4. For each step say the relevant AC, the visible result and the proof. Leave human records blank until participants supply them. Preserve each criterion's recorded status.

## Exception handling and acceptance criteria

If a flow fails, preserve an appropriately redacted local result and explain the exact step. Never substitute a historical pass or fabricate a human review. A demo is ready only when the indicated evidence can be opened and repeated.

## Output format and safety restrictions

Provide a Traditional Chinese speaking script, expected evidence, precise commands, and fallback evidence for each step. Never share real account details, private management URLs, or production data.

## Example

Rehearse the five-minute route in the demo guide and identify a fallback for a missing image.

## Pass and failure

Pass when: each demonstrated step shows its documented result on screen.

On failure: say which step failed, show the saved test evidence for it, and record the gap.

---
name: firebase-emulator-health
description: Diagnose local Firebase Emulator startup, OneDrive dependency hydration, port conflicts, and isolated group-buy test execution.
---

# Firebase Emulator Health

## Purpose and trigger conditions

Use when an Emulator fails to start, dependencies cannot be read, or local Rules and integration evidence needs renewal.

## Required inputs and preconditions

The original group-buy repository, committed lockfile, `firebase.json`, and Node/Java available on the current machine. Tests must address the demo project and localhost only.

## Workflow steps and commands

1. Run `npm run verify:environment`. Inspect failed dependency reads, CLI version, Java, edition, and occupied ports.
2. If a dependency is unreadable, inspect its actual Windows file attributes and read error. Preserve the working tree and lockfile. Rebuild generated dependencies with `npm ci --prefer-offline` only when authorized and needed.
3. Run `npm run verify:group-buy`. Firebase CLI starts and stops its own services; the command fails if any suite fails.
4. Compare Rules/integration/Playwright counts and record the actual exit status and failing case. A port already in use requires identifying the service, not terminating an unrelated process.

## Exception handling and acceptance criteria

If OneDrive cannot hydrate a source file, record the exact path and stop dependent operations. An executable CLI, reachable isolated emulators and completed test suites are required for PASS.

## Output format and safety restrictions

Return the environment facts, diagnostics, test counts, exit codes, evidence paths and outstanding checks. Never access production data or credentials, print bearer links, or delete user files.

## Example

Diagnose a blocked Firestore emulator port and report which isolated suites could run.

## Pass and failure

Pass when: `npm run verify:environment` exits 0 for dependencies, Java, ports and isolation.

On failure: report the failed prerequisite and stop before starting tests.

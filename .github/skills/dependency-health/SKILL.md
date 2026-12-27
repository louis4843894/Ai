---
name: dependency-health
description: Audit group-buy npm dependencies, trace advisory parent paths, and apply compatible fixes with verified regression results.
---

# Dependency health

Use for vulnerability or dependency maintenance. Begin with `package.json`, `package-lock.json`, and the configured Node version. Run `npm audit`, `npm audit --omit=dev`, `npm audit --json`, `npm outdated`, `npm audit fix --dry-run`, and `npm explain <package>` for advisory paths. Preserve audit exit codes and distinguish development from runtime dependencies.

Prefer lockfile-compatible fixes, inspect the proposed versions and diff, and apply in an authorized batch. Do not use `--force`, remove required packages, introduce unassessed overrides, or upgrade a major without authorization. Run `npm run verify:acceptance` after an applied update and repeat both audit commands. If a fix requires a major, document the parent, affected toolchain, proposed version, and review needed.

Output package/version, direct or transitive, parent, advisory ID, severity, runtime/dev scope, compatible fix, actual change, regression evidence and remaining risk. Example: trace the `tar` high advisory through `firebase-tools`.

## Pass and failure

Pass when: the runtime audit reports 0 vulnerabilities and `npm run verify:acceptance` exits 0 after any update.

On failure: keep the current lockfile, and report the advisory, its parent and the version that needs approval.

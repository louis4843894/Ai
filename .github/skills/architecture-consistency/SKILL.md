---
name: architecture-consistency
description: Check group-buy architecture documentation against source module boundaries, imports, rules, transactions, and public APIs after changes.
---

# Architecture consistency

Use for architectural review and documentation after code changes. Read `ARCHITECTURE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, `docs/refactor-decision.md`, route entry points, data-access exports, and security rules.

1. Trace organizer and member flows through UI, domain, database and Storage. Use `rg` to locate actual definitions and imports. Check that shared data modules do not import UI and that the data-access facade preserves existing public exports.
2. Check for cycles, duplicate requests, altered data contracts, ownership validation, atomic transactions, and public/private separation. Compare the recorded baseline and current `git diff`; report observed changes and residual risk.
3. Run `npm run typecheck`, `npm run verify:agents`, `npm run verify:ac` and `npm run verify:group-buy` as applicable. Update versioned documentation only with observed facts. Production architecture decisions require authorization.

Output a module-to-responsibility map, Mermaid dependency graph when it clarifies the change, mismatches with paths, actual test results, and decisions requiring human input. Example: validate R2 data-module extraction against unchanged callers.

## Pass and failure

Pass when: pages use the public data facade, no import cycle exists, and type and data checks exit 0.

On failure: report the path and the broken boundary; leave the code unchanged unless a fix is authorized.

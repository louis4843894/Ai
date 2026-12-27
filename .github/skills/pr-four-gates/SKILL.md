---
name: pr-four-gates
description: Review group-buy pull requests against course requirements, assertion quality, actual remote CI execution and release risk.
---

# Review a pull request

Use after local preflight. Read `docs/user-story-v1.1.md`, `docs/acceptance-matrix.md`, `.github/workflows/ci.yml`, `.github/pull_request_template.md`, the diff and PR evidence. Use local-only findings if GitHub is inaccessible. Preserve local edits and respect current authorization for each remote action.

1. **Requirements.** Compare existing Issues #1–#13 with the original stories, roles, GWT, normal scenarios and exception/boundary cases. Check implementation, tests and linked revision. Update gaps only where authorized.
2. **Test quality.** Trace each AC to meaningful assertions, including invalid input, persistence and unchanged data on failure. Identify skipped, empty, circular or over-mocked tests. Record missing manual evidence.
3. **Actual CI execution.** Check triggers, filters, conditions, test discovery and failure propagation. Use `gh repo view`, `gh pr view`, `gh pr checks`, `gh run list --workflow CI` and `gh run view <run-id> --json status,conclusion,headSha,jobs,url`. Compare the PR head and synthetic merge checkout separately. Inspect jobs, steps, retries, skipped cases and the sanitized `verification-summaries` artifact. Run `npm run verify:delivery -- <artifact-directory>` on the downloaded summaries and check the revision separately. Use `gh run view <run-id> --log-failed` privately to diagnose failures. Retest authorized fixes and verify the new run. Missing, skipped or empty checks do not establish success.
4. **Decision.** Check API compatibility, architecture, security, dependencies and cross-role regression. Recommend Request Changes while required evidence or important fixes are missing. Recommend approval only after all gates pass. Only a human reviewer can approve.

Return a Taiwanese Traditional Chinese assessment per gate with evidence, deficiencies and recheck instructions. Update the existing PR only when authorized. Keep it in draft while required evidence is missing. Do not merge, bypass review, expose credentials or publish private data. Follow the user's decision to skip classroom peer review.

## Example

Review PR #14 against the current branch, comparing both CI runs and listing unresolved AC.

## Pass and failure

Pass when: all four gates have evidence for the current head commit.

On failure: recommend Request Changes with the gate, evidence and recheck step; never approve on behalf of a person.

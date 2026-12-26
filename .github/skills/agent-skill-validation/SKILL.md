---
name: agent-skill-validation
description: Inventory and validate group-buy Copilot instructions, custom agents, skills, references, commands and actual invocation evidence.
---

# Agent and skill validation

Read `AGENTS.md`, `.github/copilot-instructions.md`, `.github/agents/`, `.github/skills/`, `package.json` and `docs/demo-guide.md`. Run `npm run verify:agents` to check files, frontmatter and references. Check documented npm scripts against the manifest. Reconcile each agent and skill with exactly one prompt and success criterion in the guide. If a check fails, report its file or prompt, fix the identified mismatch within scope and rerun the check.

For each agent/skill record trigger, scope, inputs, outputs, permissions, tools, references and one real project prompt. Distinguish file existence, format, IDE discovery, actual invocation, and quality of output. For each runtime check use a fresh VS Code Copilot chat. Select the requested reviewer in the Agent dropdown or invoke the skill via its slash command. Compare actual tool activity, inputs and output with the expected behavior. Save redacted evidence with date, commit and IDE version. Label procedures followed outside Copilot as manual SOP execution. If VS Code/Copilot runtime is unavailable, provide precise human test prompts instead of claiming runtime activation. Preserve authorization limits and never expose credentials.

Output a table with name, path, responsibility, trigger prompt, static checks, runtime status, and evidence. Example: verify the architecture reviewer and deadline boundary skill against the current branch.

## Pass and failure

Pass when: `npm run verify:agents` reports 0 static errors and each invocation has a saved record.

On failure: name the file and the failed layer; never report a later layer as passed.

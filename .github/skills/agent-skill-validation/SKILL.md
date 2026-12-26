---
name: agent-skill-validation
description: Inventory and validate group-buy Copilot instructions, custom agents, skills, references, commands and actual invocation evidence.
---

# Agent and skill validation

Read `AGENTS.md`, `.github/copilot-instructions.md`, `.github/agents/`, `.github/skills/`, `package.json` and `docs/demo-guide.md`. Run `npm run verify:agents` to check files, frontmatter and references. Check documented npm scripts against the manifest.

For each agent/skill record trigger, scope, inputs, outputs, permissions, tools, references and one real project prompt. Distinguish file existence, format, IDE discovery, actual invocation, and quality of output. Execute safe documented commands to validate their procedures; label manual SOP execution. If VS Code/Copilot runtime is unavailable, provide precise human test prompts instead of claiming runtime activation. Preserve authorization limits and never expose credentials.

Output a table with name, path, responsibility, trigger prompt, static checks, runtime status, and evidence. Example: verify the architecture reviewer and deadline boundary skill against the current branch.

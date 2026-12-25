import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const agents = readdirSync(".github/agents").filter((name) => name.endsWith(".agent.md")).map((name) => join(".github/agents", name));
const skills = readdirSync(".github/skills").filter((name) => statSync(join(".github/skills", name)).isDirectory()).map((name) => join(".github/skills", name, "SKILL.md"));
const errors = [];
for (const file of [...agents, ...skills]) {
  if (!existsSync(file)) { errors.push(`${file}: missing`); continue; }
  const content = readFileSync(file, "utf8");
  const header = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const name = header?.[1].match(/^name:\s*([\w-]+)\s*$/m)?.[1];
  const description = header?.[1].match(/^description:\s*(.+)$/m)?.[1];
  const expected = file.endsWith(".agent.md") ? basename(file, ".agent.md") : basename(dirname(file));
  if (name !== expected || !description) errors.push(`${file}: invalid name or description`);
  for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
    const reference = match[1].split("#")[0];
    if (!reference || /^(?:https?:|mailto:)/.test(reference)) continue;
    if (!existsSync(resolve(dirname(file), decodeURIComponent(reference)))) errors.push(`${file}: missing ${reference}`);
  }
  console.log(file);
}
for (const file of [".github/copilot-instructions.md", "AGENTS.md"]) if (!existsSync(file)) errors.push(`${file}: missing`);
console.log(`${agents.length} agents, ${skills.length} skills, ${errors.length} static errors`);
for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;

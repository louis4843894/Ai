import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const agents = readdirSync(".github/agents").filter((name) => name.endsWith(".agent.md")).map((name) => join(".github/agents", name));
const skills = readdirSync(".github/skills").filter((name) => statSync(join(".github/skills", name)).isDirectory()).map((name) => join(".github/skills", name, "SKILL.md"));
const instructions = [".github/copilot-instructions.md", "AGENTS.md"];
const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
const errors = [];
for (const file of [...agents, ...skills]) {
  if (!existsSync(file)) { errors.push(`${file}: missing`); continue; }
  const content = readFileSync(file, "utf8");
  const header = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const name = header?.[1].match(/^name:\s*([\w-]+)\s*$/m)?.[1];
  const description = header?.[1].match(/^description:\s*(.+)$/m)?.[1];
  const expected = file.endsWith(".agent.md") ? basename(file, ".agent.md") : basename(dirname(file));
  if (name !== expected || !description) errors.push(`${file}: invalid name or description`);
  if (file.endsWith(".agent.md")) {
    const tools = header?.[1].match(/^tools: \[(.+)\]$/m)?.[1]
      .split(",").map((tool) => tool.trim().replace(/^['"]|['"]$/g, ""));
    const allowed = expected === "qa-reviewer" ? ["read", "search", "execute"] : ["read", "search"];
    if (!tools || tools.length !== allowed.length || !allowed.every((tool) => tools.includes(tool))) {
      errors.push(`${file}: invalid review tool allowlist`);
    }
  }
  for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
    const reference = match[1].split("#")[0];
    if (!reference || /^(?:https?:|mailto:)/.test(reference)) continue;
    if (!existsSync(resolve(dirname(file), decodeURIComponent(reference)))) errors.push(`${file}: missing ${reference}`);
  }
  console.log(file);
}
for (const file of [...agents, ...skills, ...instructions]) {
  if (!existsSync(file)) {
    if (instructions.includes(file)) errors.push(`${file}: missing`);
    continue;
  }
  const content = readFileSync(file, "utf8");
  for (const match of content.matchAll(/\bnpm(?:\.cmd)? run ([a-z][\w:-]*)/g)) {
    if (!Object.hasOwn(scripts, match[1])) errors.push(`${file}: unknown npm script ${match[1]}`);
  }
}
console.log(`${agents.length} agents, ${skills.length} skills, ${errors.length} static errors`);
for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;

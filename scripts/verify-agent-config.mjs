import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const agents = readdirSync(".github/agents").filter((name) => name.endsWith(".agent.md")).map((name) => join(".github/agents", name));
const skills = readdirSync(".github/skills").filter((name) => statSync(join(".github/skills", name)).isDirectory()).map((name) => join(".github/skills", name, "SKILL.md"));
const instructions = [".github/copilot-instructions.md", "AGENTS.md"];
const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
const errors = [];
const inventory = new Map();
const reviewers = new Map([
  ["requirements-reviewer", ["read", "search"]],
  ["architecture-reviewer", ["read", "search"]],
  ["qa-reviewer", ["read", "search", "execute"]],
]);

function checkDefinition(file, content) {
  const agent = file.endsWith(".agent.md");
  const expected = agent ? basename(file, ".agent.md") : basename(dirname(file));
  if (inventory.has(expected)) errors.push(`${file}: duplicate agent or skill name`);
  inventory.set(expected, agent ? "agent" : "skill");

  // Check the project's single-line frontmatter convention. IDE discovery is a separate manual check.
  const header = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] ?? "";
  const fields = [...header.matchAll(/^([\w-]+):/gm)].map((field) => field[1]);
  if (new Set(fields).size !== fields.length) errors.push(`${file}: duplicate frontmatter field`);
  const name = header.match(/^name:[ \t]*([a-z0-9-]+)[ \t]*$/m)?.[1];
  const description = header.match(/^description:[ \t]*(.+)$/m)?.[1].trim().replace(/^["']|["']$/g, "").trim();
  if (name !== expected || !description) {
    errors.push(`${file}: invalid name or description`);
  }
  if (/^user-invocable:[ \t]*false\b/m.test(header)) errors.push(`${file}: unavailable for manual invocation`);
  if (agent) {
    const tools = header.match(/^tools: \[(.+)\]$/m)?.[1]
      .split(",").map((tool) => tool.trim().replace(/^['"]|['"]$/g, ""));
    const allowed = reviewers.get(expected);
    if (!allowed || !tools || tools.length !== allowed.length || !allowed.every((tool) => tools.includes(tool))) {
      errors.push(`${file}: invalid review tool allowlist`);
    }
    if (!/^## Stop conditions\s+[^#\s]/m.test(content)) errors.push(`${file}: missing stop conditions`);
  } else if (!/\bnpm(?:\.cmd)? run [a-z]/.test(content)) {
    errors.push(`${file}: missing project verification command`);
  }
  if (!agent && !(/^Pass when: \S/m.test(content) && /^On failure: \S/m.test(content))) {
    errors.push(`${file}: missing pass or failure criteria`);
  }
  if (!/(?:\bExample(?: prompt)?:[ \t]+|^## Example\s+)\S/m.test(content)) errors.push(`${file}: missing example prompt`);
}

function checkReferences(file, content) {
  for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
    const reference = match[1].split("#")[0];
    if (!reference || /^(?:https?:|mailto:)/.test(reference)) continue;
    if (!existsSync(resolve(dirname(file), decodeURIComponent(reference)))) errors.push(`${file}: missing ${reference}`);
  }
  // Also check repository paths in code spans, including scripts with command arguments.
  const projectPath = /^(?:(?:\.github|app|components|docs|lib|scripts|tests)\/[^\s]*|[\w.-]+\.(?:md|json|rules|ts)|\.firebaserc)$/;
  for (const match of content.matchAll(/`([^`\r\n]+)`/g)) {
    const path = match[1].replace(/^node /, "").split(" ")[0];
    if (projectPath.test(path) && !existsSync(path)) errors.push(`${file}: missing project path ${path}`);
  }
  for (const match of content.matchAll(/\bnpm(?:\.cmd)? run ([a-z][\w:-]*)/g)) {
    if (!Object.hasOwn(scripts, match[1])) errors.push(`${file}: unknown npm script ${match[1]}`);
  }
}

for (const file of [...agents, ...skills, ...instructions]) {
  if (!existsSync(file)) { errors.push(`${file}: missing`); continue; }
  const content = readFileSync(file, "utf8");
  if (!instructions.includes(file)) checkDefinition(file, content);
  checkReferences(file, content);
  console.log(file);
}
for (const name of reviewers.keys()) {
  if (inventory.get(name) !== "agent") errors.push(`Missing reviewer: ${name}`);
}

const guide = readFileSync("docs/demo-guide.md", "utf8").split(/^## 現場 Agent／Skill 驗收\r?$/m)[1]?.split(/^## /m)[0] ?? "";
const prompts = new Set();
for (const row of guide.matchAll(/^\| ([a-z0-9-]+) \| ([^|\r\n]+) \| ([^|\r\n]+) \|$/gm)) {
  const [, name, prompt, criteria] = row;
  if (!inventory.has(name) || prompts.has(name)) errors.push(`Unexpected or duplicate demo prompt: ${name}`);
  if (!prompt.trim() || !criteria.trim() || (inventory.get(name) === "skill" && !prompt.startsWith(`/${name} `))) {
    errors.push(`Invalid demo prompt or success criteria: ${name}`);
  }
  prompts.add(name);
}
for (const name of inventory.keys()) {
  if (!prompts.has(name)) errors.push(`Missing demo prompt: ${name}`);
}
console.log(`${agents.length} agents, ${skills.length} skills, ${errors.length} static errors, ${prompts.size} demo prompts`);
for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;

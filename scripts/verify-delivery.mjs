import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values: { aggregate, sha }, positionals } = parseArgs({
  options: { aggregate: { type: "boolean" }, sha: { type: "string" } },
  allowPositionals: true,
});
if (positionals.length > 1) throw new Error("Expected at most one evidence directory");
const folder = positionals[0] ?? "reports";
const fullSha = /^[a-f0-9]{40}$/i;
let revision = sha ?? process.env.GITHUB_SHA;
if (revision !== undefined && !fullSha.test(revision)) throw new Error("Expected a full 40-character checkout SHA");

const report = readFileSync("docs/current-acceptance.md", "utf8").split(/^## /m);
const acceptance = JSON.parse(execFileSync(process.execPath, ["scripts/verify-ac.mjs"], { encoding: "utf8" }));

function reportRow(section, label) {
  const rows = report.find((part) => part.startsWith(`${section}. `))?.split(/\r?\n/)
    .filter((line) => line.startsWith(`| ${label} |`));
  if (rows?.length !== 1) throw new Error(`Expected one row for ${label} in section ${section}`);
  return rows[0].split("|").slice(1, -1).map((cell) => cell.trim());
}

function evidence(command) {
  const name = command.replaceAll(":", "-");
  const data = JSON.parse(readFileSync(join(folder, `${name}.json`), "utf8"));
  if (data.command !== `npm run ${command}` || data.exitCode !== 0) throw new Error(`Wrong command or unsuccessful check: ${name}`);
  if (typeof data.commit !== "string" || !fullSha.test(data.commit)) throw new Error(`Invalid checkout SHA: ${name}`);
  revision ??= data.commit;
  if (data.commit.toLowerCase() !== revision.toLowerCase()) throw new Error(`Different checkout SHA: ${name}`);
  if (!Array.isArray(data.summary) || data.summary.some((line) => typeof line !== "string" || /[\r\n]/.test(line))) {
    throw new Error(`Invalid summary: ${name}`);
  }
  return data.summary;
}

// CI produces one capture per command. Local acceptance runs these commands as a single chain.
const commands = ["verify:environment", "verify:agents", "verify:ac", "lint", "typecheck", "test:unit", "verify:group-buy", "build", "verify:smoke"];
const captures = new Map((aggregate ? ["verify:acceptance"] : commands).map((command) => [command, evidence(command)]));
const combined = captures.get("verify:acceptance");
const acLines = combined?.filter((line) => line.startsWith('"')) ?? captures.get("verify:ac");
const expected = {
  stories: acceptance.stories,
  criteria: acceptance.criteria,
  ...acceptance.statuses,
  ...acceptance.coverage,
  acceptanceRate: acceptance.acceptanceRate,
};
if (acLines.length !== Object.keys(expected).length || Object.entries(expected).some(([key, value]) =>
  !acLines.some((line) => line.replace(/,$/, "") === `"${key}": ${value}`))) {
  throw new Error("Captured AC counts differ from the current matrix");
}
const agentLines = combined?.filter((line) => /^\d+ agents,/.test(line)) ?? captures.get("verify:agents");
if (agentLines.length !== 1 || !/^[1-9]\d* agents, [1-9]\d* skills, 0 static errors(?:,|$)/.test(agentLines[0])) {
  throw new Error("Missing or invalid agent verification summary");
}

// Each Vitest suite reports files and cases. Playwright reports cases started and passed.
if (!aggregate && captures.get("test:unit").length !== 2) throw new Error("Invalid unit test summary");
const testLines = combined
  ? combined.filter((line) => /^(?:Test Files\s|Tests\s|Running |\d+ (?:passed|failed|skipped|flaky)\b)/.test(line))
  : [...captures.get("test:unit"), ...captures.get("verify:group-buy")];
if (testLines.length !== 8) throw new Error("Expected three complete Vitest suites and one Playwright suite");

function suiteRow(label) {
  const [, files, cases, passed, failed, skipped, exit] = reportRow("C", label);
  if (![files, cases].every((value) => /^[1-9]\d*$/.test(value)) || cases !== passed
    || [failed, skipped, exit].some((value) => value !== "0")) {
    throw new Error(`Invalid file, test, pass, failure, skip or exit count for ${label}`);
  }
  return { files: Number(files), cases: Number(cases) };
}

function fileCount(directory, suffix) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(suffix)).length;
}

const suites = [
  { labels: ["Unit"], directory: "lib" },
  { labels: ["Firestore Rules", "Storage Rules"], directory: "tests/rules" },
  { labels: ["Integration"], directory: "tests/integration" },
];
let totalFiles = 0;
let totalCases = 0;
for (const [index, { labels, directory }] of suites.entries()) {
  const rows = labels.map(suiteRow);
  const files = rows.reduce((sum, row) => sum + row.files, 0);
  const cases = rows.reduce((sum, row) => sum + row.cases, 0);
  const fileSummary = testLines[2 * index].match(/^Test Files\s+(\d+) passed \((\d+)\)$/);
  const caseSummary = testLines[2 * index + 1].match(/^Tests\s+(\d+) passed \((\d+)\)$/);
  const sourceFiles = fileCount(directory, ".test.ts");
  if (!fileSummary || !caseSummary || sourceFiles !== files
    || fileSummary.slice(1).some((count) => Number(count) !== files)
    || caseSummary.slice(1).some((count) => Number(count) !== cases)) {
    throw new Error(`${labels.join(" + ")}: report has ${files} files and ${cases} cases, found ${sourceFiles} files and captured ${fileSummary?.[1] ?? "?"}/${fileSummary?.[2] ?? "?"} files and ${caseSummary?.[1] ?? "?"}/${caseSummary?.[2] ?? "?"} cases`);
  }
  totalFiles += files;
  totalCases += cases;
}

// Playwright's list reporter supplies case counts only. Count spec files separately.
const browser = suiteRow("Playwright");
const running = testLines[6].match(/^Running (\d+) tests? using [1-9]\d* workers?$/);
const passed = testLines[7].match(/^(\d+) passed \([^)]+\)$/);
const specFiles = fileCount("tests/e2e", ".spec.ts");
if (Number(running?.[1]) !== browser.cases || Number(passed?.[1]) !== browser.cases || specFiles !== browser.files) {
  throw new Error(`Playwright: report has ${browser.files} files and ${browser.cases} cases, found ${specFiles} specs and captured ${passed?.[1] ?? "?"}/${running?.[1] ?? "?"} cases`);
}
totalFiles += browser.files;
totalCases += browser.cases;
const total = suiteRow("合計");
if (total.files !== totalFiles || total.cases !== totalCases) throw new Error("Inconsistent overall suite totals");

const routes = ["/", "/groups/smoke-test", "/g/smoke-test", "/orders/smoke-test/invalid-token"];
const probes = combined?.filter((line) => line.startsWith("/")) ?? captures.get("verify:smoke");
const smoke = reportRow("C", "Production smoke");
if (probes.length !== routes.length || routes.some((route) => !probes.includes(`${route} HTTP 200`))
  || smoke[2] !== `${routes.length} 路由` || Number(smoke[3]) !== routes.length
  || [smoke[4], smoke[5], smoke[6]].some((value) => value !== "0")) {
  throw new Error("Expected each production smoke route to pass exactly once");
}

for (const [status, count] of Object.entries({ ...acceptance.statuses, "合計": acceptance.criteria })) {
  if (reportRow("B", status)[2] !== String(count)) throw new Error(`Report status ${status} differs from the matrix`);
}
console.log(`Delivery evidence matches ${acceptance.criteria} AC records, ${totalFiles} test files, ${totalCases} cases and all smoke probes (${folder}, ${revision}).`);

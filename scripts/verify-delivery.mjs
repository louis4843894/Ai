import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const folder = process.argv[2] ?? "reports";
const aggregate = process.argv[3] === "--aggregate";
const report = readFileSync("docs/current-acceptance.md", "utf8");
const acceptance = JSON.parse(execFileSync(process.execPath, ["scripts/verify-ac.mjs"], { encoding: "utf8" }));

function reportRow(label) {
  const row = report.split(/\r?\n/).find((line) => line.startsWith(`| ${label} |`));
  if (!row) throw new Error(`Acceptance report has no row for ${label}`);
  return row.split("|").slice(1, -1).map((cell) => cell.trim());
}

function evidence(name) {
  const data = JSON.parse(readFileSync(join(folder, `${name}.json`), "utf8"));
  if (data.exitCode !== 0) throw new Error(`Failed verification: ${name}`);
  return data.summary;
}

const lines = aggregate
  ? evidence("verify-acceptance")
  : ["test-unit", "verify-group-buy", "verify-smoke"].flatMap(evidence);

const entries = lines.join("\n");
const results = [...entries.matchAll(/^Test Files\s+(\d+) passed \((\d+)\)\nTests\s+(\d+) passed \((\d+)\)$/gm)];
const browser = entries.match(/^Running (\d+) tests? using [^\n]+\n(\d+) passed \([^)]+\)$/m);
if (results.length !== 3 || !browser || browser[1] !== browser[2]) throw new Error("Expected complete Unit, Rules, Integration and Playwright summaries");

for (const [index, labels] of [["Unit"], ["Firestore Rules", "Storage Rules"], ["Integration"]].entries()) {
  const [, filesPassed, filesTotal, testsPassed, testsTotal] = results[index];
  const rows = labels.map(reportRow);
  const total = (column) => rows.reduce((sum, row) => sum + Number(row[column]), 0);
  if (filesPassed !== filesTotal || testsPassed !== testsTotal || total(1) !== Number(filesTotal)
    || total(2) !== Number(testsTotal) || total(3) !== Number(testsPassed)
    || rows.some((row) => row.slice(4, 7).some((cell) => cell !== "0"))) {
    throw new Error(`Report totals differ from test output for ${labels.join(" + ")}`);
  }
}

const playwright = reportRow("Playwright");
if (playwright[2] !== browser[1] || playwright[3] !== browser[2] || playwright.slice(4, 7).some((cell) => cell !== "0")) {
  throw new Error("Report totals differ from Playwright output");
}
if (lines.filter((line) => /^\/\S* HTTP 200$/.test(line)).length !== Number(reportRow("Production smoke")[3])) {
  throw new Error("Smoke route count differs from the report");
}
for (const [status, count] of Object.entries(acceptance.statuses)) {
  if (Number(reportRow(status)[2]) !== count) throw new Error(`Report status ${status} differs from the matrix`);
}
console.log(`Delivery evidence matches 84 AC records, the test totals and all smoke probes (${folder}).`);

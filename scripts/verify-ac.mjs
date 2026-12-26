import { existsSync, readFileSync } from "node:fs";

const matrix = readFileSync("docs/acceptance-matrix.md", "utf8");
const original = readFileSync("docs/user-story-v1.1.md", "utf8");
const stories = new Map();
const implementationStories = new Set();
let current;
for (const line of matrix.split(/\r?\n/)) {
  const heading = line.match(/^## (US-\d{2})\b/);
  if (heading) {
    current = heading[1];
    if (stories.has(current)) throw new Error(`Duplicate ${current}`);
    stories.set(current, new Set());
  }
  if (line.startsWith("Implementation:")) {
    const paths = [...line.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
    if (!current || implementationStories.has(current) || !paths.length) throw new Error(`Invalid implementation references: ${current}`);
    for (const file of paths) {
      if (!existsSync(file)) throw new Error(`Missing implementation for ${current}: ${file}`);
    }
    implementationStories.add(current);
  }
  const row = line.match(/^\| (AC\d{2}) \|(.+)\|$/);
  if (!row) continue;
  if (!current || row[2].split("|").some((cell) => !cell.trim())) throw new Error(`Incomplete AC row: ${line}`);
  const ids = stories.get(current);
  if (ids.has(row[1])) throw new Error(`Duplicate ${current}/${row[1]}`);
  ids.add(row[1]);
}

function expand(value) {
  const ids = [];
  for (const match of value.matchAll(/AC(\d{2})(?:[–-](?:AC)?(\d{2}))?/g)) {
    for (let number = Number(match[1]); number <= Number(match[2] ?? match[1]); number++) {
      ids.push(`AC${String(number).padStart(2, "0")}`);
    }
  }
  return ids;
}

const states = ["PASS", "FAIL", "BLOCKED", "PENDING REVIEW", "NOT RUN", "N/A"];
const totals = Object.fromEntries(states.map((state) => [state, 0]));
const coverage = { full: 0, partial: 0, none: 0 };
const summarized = new Set();
const statusByKey = new Map();
const coverageByKey = new Map();
for (const line of matrix.split(/\r?\n/)) {
  if (!/^\| US-\d{2} \|/.test(line)) continue;
  const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
  if (cells.length !== 8) continue;
  const [story] = cells;
  const expected = stories.get(story);
  if (!expected || summarized.has(story)) throw new Error(`Invalid summary row: ${story}`);
  summarized.add(story);
  const assigned = new Set();
  for (let index = 0; index < states.length; index++) {
    for (const id of expand(cells[index + 1])) {
      if (!expected.has(id) || assigned.has(id)) throw new Error(`Invalid status assignment ${story}/${id}`);
      assigned.add(id);
      totals[states[index]]++;
      statusByKey.set(`${story} ${id}`, states[index]);
    }
  }
  if (assigned.size !== expected.size) throw new Error(`Incomplete status assignments: ${story}`);

  const covered = new Set();
  for (const match of cells[7].matchAll(/(完整|部分|無)：([^；]+)/g)) {
    const key = { 完整: "full", 部分: "partial", 無: "none" }[match[1]];
    const ids = match[2].includes("其餘") ? [...expected].filter((id) => !covered.has(id)) : expand(match[2]);
    for (const id of ids) {
      if (!expected.has(id) || covered.has(id)) throw new Error(`Invalid coverage assignment ${story}/${id}`);
      covered.add(id);
      coverage[key]++;
      coverageByKey.set(`${story} ${id}`, match[1]);
    }
  }
  if (covered.size !== expected.size) throw new Error(`Incomplete coverage assignments: ${story}`);
}
const count = [...stories.values()].reduce((sum, ids) => sum + ids.size, 0);
if (stories.size !== 13 || count !== 84 || summarized.size !== stories.size || implementationStories.size !== stories.size) throw new Error(`Expected 13 stories and implementations and 84 ACs; found ${stories.size}/${implementationStories.size}/${count}`);
let sourceStory;
const sourceIds = new Set();
for (const line of original.split(/\r?\n/)) {
  const heading = line.match(/^## (US-\d{2})\b/);
  if (heading) sourceStory = heading[1];
  const criterion = line.match(/^- (AC\d{2})\b/);
  if (!criterion) continue;
  const id = `${sourceStory}/${criterion[1]}`;
  if (sourceIds.has(id) || !stories.get(sourceStory)?.has(criterion[1])) throw new Error(`Original requirement mismatch: ${id}`);
  sourceIds.add(id);
}
if (sourceIds.size !== count) throw new Error(`Original document has ${sourceIds.size} criteria; matrix has ${count}`);
const evidenceIds = new Set();
for (const row of matrix.matchAll(/^\| (US-\d{2} AC\d{2}) \| (PASS|FAIL|BLOCKED|NOT RUN|PENDING REVIEW|N\/A) \| (完整|部分|無) \| (.+) \|$/gm)) {
  const [, id, status, extent, note] = row;
  if (evidenceIds.has(id) || statusByKey.get(id) !== status || coverageByKey.get(id) !== extent || !note.trim()) {
    throw new Error(`Current AC evidence disagrees with summary: ${id}`);
  }
  evidenceIds.add(id);
}
if (evidenceIds.size !== count) throw new Error(`Current evidence rows: ${evidenceIds.size}/${count}`);
console.log(JSON.stringify({ stories: stories.size, criteria: count, statuses: totals, coverage, acceptanceRate: totals.PASS / (count - totals["N/A"]) }, null, 2));
// This command validates the accounting; unresolved acceptance criteria remain visible in its output.

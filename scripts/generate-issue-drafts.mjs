import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = readFileSync("docs/user-story-v1.1.md", "utf8");
const matrix = readFileSync("docs/acceptance-matrix.md", "utf8");
const evidence = new Map([...matrix.matchAll(/^\| (US-\d{2} AC\d{2}) \| (PASS|FAIL|BLOCKED|NOT RUN|PENDING REVIEW|N\/A) \| (完整|部分|無) \| (.+) \|$/gm)].map((row) => [row[1], `${row[2]}（${row[3]}）：${row[4]}`]));
const matrixByStory = new Map([...matrix.matchAll(/^## (US-\d{2})\b[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)].map(([, id, text]) => [id, text]));
const repo = "https://github.com/louis4843894/Ai";
const revision = process.argv[2];
if (revision && !/^[a-f0-9]{40}$/.test(revision)) throw new Error("Expected a full Git commit SHA");
const normal = { "US-01": [1,2,6], "US-02": [1,3,4], "US-03": [1,2], "US-04": [3,5], "US-05": [1,2,5], "US-06": [1,3,5], "US-07": [1,3,4], "US-08": [1,2,3,4], "US-09": [1,2,3,4,5,6], "US-10": [1,2,4], "US-11": [1,4,5], "US-12": [1,2,3,5], "US-13": [1,3,5] };
const out = "reports/issues";
mkdirSync(out, { recursive: true });
const records = [];
const blocks = source.split(/^## (?=US-\d{2}\s)/m).slice(1);
for (const block of blocks) {
  const lines = block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const [id] = lines[0].split(/\s+/);
  const criteria = lines.filter((line) => /^- AC\d{2}\s/.test(line));
  const story = lines.find((line) => line.startsWith("身為"));
  const precondition = lines.find((line) => line.startsWith("前置條件"));
  const scope = lines.find((line) => line.startsWith("技術範圍"));
  if (!story || !precondition || !scope || criteria.length < 6) throw new Error(`Incomplete source ${id}`);
  const scenarios = criteria.map((line, index) => ({ line, normal: normal[id].includes(index + 1) }));
  const matrixSection = matrixByStory.get(id) ?? "";
  const gwt = [...matrixSection.matchAll(/^\| (AC\d{2}) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|/gm)];
  const implementation = matrixSection.match(/^Implementation: (.+)$/m)?.[1]?.trim();
  if (gwt.length !== criteria.length || !implementation) throw new Error(`Incomplete matrix scenarios or implementation for ${id}`);
  const title = lines[0].replace(/\s+/g, " ");
  const body = [
    `## User Story ${id}`, story,
    "## 背景與前置條件", lines[1], precondition,
    "## 實作範圍", scope,
    "## Acceptance Criteria", "勾選依目前已完整執行的 AC 證據判定，個別 Issue 仍維持開啟供最終驗收。", ...criteria.map((line) => {
      const key = `${id} ${line.match(/AC\d{2}/)[0]}`;
      const completed = evidence.get(key)?.startsWith("PASS");
      return `- [${completed ? "x" : " "}] ${line.slice(2)}`;
    }),
    "## 正常情境", ...scenarios.filter((item) => item.normal).map((item) => item.line),
    "## 異常及邊界情境", ...scenarios.filter((item) => !item.normal).map((item) => item.line),
    "## Given / When / Then",
    [
      "| AC | Given | When | Then |",
      "|---|---|---|---|",
      ...gwt.map(([, criterion, given, when, then]) => `| ${criterion} | ${given.trim()} | ${when.trim()} | ${then.trim()} |`),
    ].join("\n"),
    "## 對應實作", implementation,
    "## 測試要求與目前證據", ...criteria.map((line) => {
      const key = `${id} ${line.match(/AC\d{2}/)[0]}`;
      const result = evidence.get(key);
      if (!result) throw new Error(`Missing ${key}`);
      return `- ${key} ${result}`;
    }),
    "## 完成條件", "上述適用 AC 均有當前版本實際斷言與結果；必要測試、遠端 CI 與人工審查完成後，由負責人確認。", "規格及 GWT 對照請見專案 `docs/user-story-v1.1.md`、`docs/acceptance-matrix.md`。未完整驗收項目維持開啟狀態。",
    [`[PR #14](${repo}/pull/14)`, revision ? `[驗證版本](${repo}/commit/${revision})` : "", `[AC 矩陣](${repo}/blob/${revision ?? "copilot/acceptance-readiness-20261225"}/docs/acceptance-matrix.md)`].filter(Boolean).join(" · "),
  ].join("\n\n");
  const path = join(out, `${id}.md`);
  writeFileSync(path, body, "utf8");
  records.push({ id, title, path });
}
if (records.length !== 13 || evidence.size !== 84) throw new Error("Expected 13 issues and 84 evidence rows");
writeFileSync(join(out, "index.json"), JSON.stringify(records, null, 2));
console.log(`Generated ${records.length} issue bodies grounded in ${evidence.size} AC records`);

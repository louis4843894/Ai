import { mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const allowed = new Set(["verify:environment", "verify:agents", "verify:ac", "lint", "typecheck", "test:unit", "verify:group-buy", "verify:refactor", "build", "verify:smoke", "verify:acceptance"]);
const command = process.argv[2];
if (!allowed.has(command)) throw new Error("Choose a configured verification command");
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error("Run this command through npm run verify:capture");

const start = Date.now();
const result = spawnSync(process.execPath, [npmCli, "run", command], {
  encoding: "utf8",
  maxBuffer: 20 * 1024 * 1024,
});
const safeOutput = `${result.stdout ?? ""}\n${result.stderr ?? ""}`
  .replace(/(\/orders\/[^/\s"'<>]+\/)[a-f0-9]{32}/gi, "$1[redacted]")
  .replace(/("orderToken"\s*:\s*(?:\{"stringValue":\s*)?")[a-f0-9]{32}/gi, "$1[redacted]")
  .replace(/([?&](?:token|access_token|id_token)=)[^&\s"'<>]+/gi, "$1[redacted]")
  .replace(/((?:%3F|%26)(?:token|access_token|id_token)%3D)[^%&\s"'<>]+/gi, "$1[redacted]")
  .replace(/("(?:accessToken|idToken|refreshToken|downloadTokens?)"\s*:\s*")[^"]+/gi, "$1[redacted]")
  .replace(/(\bBearer )[a-z0-9._~-]+/gi, "$1[redacted]")
  .replace(/\b[a-f0-9]{32}\b/gi, "[redacted]");
console.log(safeOutput);
const summary = safeOutput.split(/\r?\n/).map((line) => line.replace(/\x1b\[[0-9;]*m/g, "").trim()).filter((line) =>
  /^(?:Test Files\s+|Tests\s+|Running \d+ tests? using |\d+ (?:passed|failed|skipped|flaky)\s*\(|\/[^ ]* HTTP \d{3}$|\d+ agents, \d+ skills,|"(?:stories|criteria|PASS|FAIL|BLOCKED|NOT RUN|PENDING REVIEW|N\/A|full|partial|none|acceptanceRate)":)/.test(line),
);
const revision = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" });
const workingTree = spawnSync("git", ["status", "--porcelain"], { encoding: "utf8" });
mkdirSync("reports", { recursive: true });
writeFileSync(join("reports", `${command.replaceAll(":", "-")}.json`), JSON.stringify({
  command: `npm run ${command}`,
  commit: process.env.GITHUB_SHA ?? (revision.status === 0 ? revision.stdout.trim() : null),
  startedAt: new Date(start).toISOString(),
  runtime: { node: process.version, platform: process.platform },
  worktreeDirty: workingTree.status === 0 ? workingTree.stdout.trim().length > 0 : null,
  exitCode: result.status ?? 1,
  durationMs: Date.now() - start,
  summary,
}, null, 2));
process.exitCode = result.status ?? 1;

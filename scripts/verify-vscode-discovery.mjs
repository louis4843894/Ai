import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

// Local Windows check only. The proposed chatPromptFiles API may change between VS Code releases.
if (process.platform !== "win32") throw new Error("Use Windows with a local installation of VS Code.");
const workspace = resolve(import.meta.dirname, "..");
const code = [process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Programs"), process.env.ProgramFiles]
  .filter(Boolean).map((dir) => join(dir, "Microsoft VS Code", "Code.exe")).find(existsSync);
if (!code) throw new Error("VS Code not found in its standard user or system installation directory.");

const expected = {
  agents: readdirSync(join(workspace, ".github/agents")).filter((f) => f.endsWith(".agent.md"))
    .map((f) => ({ name: basename(f, ".agent.md"), file: ".github/agents/" + f })),
  skills: readdirSync(join(workspace, ".github/skills"), { withFileTypes: true }).filter((d) => d.isDirectory())
    .map(({ name }) => ({ name, file: ".github/skills/" + name + "/SKILL.md" })),
};
if (!expected.agents.length || !expected.skills.length) throw new Error("Missing agent or skill files.");
const inventory = [...expected.agents, ...expected.skills];
const fingerprint = () => {
  const hash = createHash("sha256");
  for (const { file } of inventory) hash.update(file).update(readFileSync(join(workspace, file)));
  return hash.digest("hex");
};
const filesSha256 = fingerprint();
const start = Date.now();
const temp = realpathSync(tmpdir());
const probe = mkdtempSync(join(temp, "group-buy-discovery-"));
const extension = join(probe, "reader");
const output = join(workspace, "reports", "vscode-discovery.json");

try {
  mkdirSync(extension);
  mkdirSync(join(probe, "data"));
  mkdirSync(join(probe, "extensions"));
  writeFileSync(join(extension, "package.json"), JSON.stringify({
    name: "discovery-reader", publisher: "group-buy", version: "0.0.1",
    engines: { vscode: "^1.151.0" }, main: "./reader.js", enabledApiProposals: ["chatPromptFiles"],
    capabilities: { untrustedWorkspaces: { supported: true } },
  }));
  writeFileSync(join(extension, "expected.json"), JSON.stringify({ workspace, expected }));
  writeFileSync(join(extension, "reader.js"), String.raw`
const vscode = require("vscode");
const { writeFileSync } = require("node:fs");
const { join, relative } = require("node:path");
const { workspace, expected } = require("./expected.json");
exports.activate = () => async () => {
  const folders = vscode.workspace.workspaceFolders;
  if (folders?.length !== 1 || relative(workspace, folders[0].uri.fsPath)) throw new Error("Incorrect test workspace");
  const source = new vscode.CancellationTokenSource();
  function discover(kind, resources) {
    return expected[kind].filter(({ name, file }) => resources.some((r) =>
      r.source === "local" && r.uri.scheme === "file" && r.name === name &&
      relative(workspace, r.uri.fsPath).replaceAll("\\", "/") === file &&
      r.userInvocable === true && (kind !== "agents" || r.enabled === true)
    )).map(({ name }) => name);
  }
  try {
    const agents = discover("agents", await vscode.chat.getCustomAgents(source.token));
    const skills = discover("skills", await vscode.chat.getSkills(source.token));
    writeFileSync(join(__dirname, "result.json"), JSON.stringify({
      vscode: vscode.version, workspaceTrusted: vscode.workspace.isTrusted, agents, skills,
    }));
  } finally { source.dispose(); }
};
`);
  writeFileSync(join(extension, "tests.js"), `
exports.run = async () => {
  const extension = require("vscode").extensions.getExtension("group-buy.discovery-reader");
  const discover = await extension.activate();
  await discover();
};
`);
  // Do not inherit user credentials, VS Code IPC, ELECTRON_RUN_AS_NODE or Node startup hooks.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
    /^(appdata|localappdata|path|pathext|programfiles|systemroot|temp|tmp|userprofile|windir|comspec)$/i.test(k)));
  const processResult = spawnSync(code, [
    "--disable-extensions", "--disable-updates", "--disable-telemetry", "--disable-experiments",
    "--disable-background-networking", "--skip-welcome", "--skip-release-notes",
    "--enable-proposed-api=group-buy.discovery-reader",
    "--user-data-dir=" + join(probe, "data"), "--extensions-dir=" + join(probe, "extensions"),
    "--extensionDevelopmentPath=" + extension, "--extensionTestsPath=" + join(extension, "tests.js"), workspace,
  ], { env, windowsHide: true, stdio: "ignore", timeout: 90000 });
  const result = join(extension, "result.json");
  if (processResult.status !== 0 || !existsSync(result)) {
    throw new Error("VS Code discovery failed. Check the installed version and chatPromptFiles API support.");
  }
  if (fingerprint() !== filesSha256) throw new Error("Agent or skill files changed during discovery. Run again.");
  const evidence = JSON.parse(readFileSync(result, "utf8"));
  const missing = Object.keys(expected).flatMap((kind) =>
    expected[kind].filter(({ name }) => !evidence[kind].includes(name)).map(({ file }) => file));
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify({
    command: "node scripts/verify-vscode-discovery.mjs", startedAt: new Date(start).toISOString(),
    durationMs: Date.now() - start, filesSha256, scope: "Level 3 discovery only", ...evidence,
    missing, exitCode: missing.length ? 1 : 0,
  }, null, 2) + "\n");
  if (missing.length) throw new Error("Missing or disabled resources: " + missing.join(", "));
  console.log(`VS Code ${evidence.vscode} discovered ${evidence.agents.length} agents and ${evidence.skills.length} skills (level 3 only).`);
} finally {
  const target = realpathSync(probe);
  if (target === probe && dirname(target) === temp && /^group-buy-discovery-[a-zA-Z0-9]{6}$/.test(basename(target))) {
    rmSync(target, { recursive: true, maxRetries: 5, retryDelay: 300 });
  }
}

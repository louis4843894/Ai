import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { emulatorJava } from "./emulator-java.mjs";

const args = process.argv.slice(2);
const [command, projectFlag, project, onlyFlag, services, task] = args;
const allowed = new Map([
  ["npm run test:rules && npm run test:integration && npm run test:e2e", "auth,firestore,storage"],
  ["node scripts/compare-r3-revisions.mjs", "firestore"],
  ["npm run test:integration -- image-service.integration.test.ts", "auth,firestore,storage"],
]);
const verify = args.length === 6 && command === "emulators:exec"
  && projectFlag === "--project" && project === "demo-group-buy"
  && onlyFlag === "--only" && allowed.get(task) === services;
if (!verify && !(args.length === 1 && command === "--version")) {
  throw new Error("Only the configured demo-group-buy emulator checks and --version are allowed.");
}

const java = emulatorJava();
console.log("Java " + java.version + " (" + java.source + ")");
const cli = join(import.meta.dirname, "../node_modules/firebase-tools/lib/bin/firebase.js");
const result = spawnSync(process.execPath, [cli, ...args], {
  env: java.env, stdio: "inherit", windowsHide: true,
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

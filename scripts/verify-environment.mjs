import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";

const require = createRequire(import.meta.url);
const errors = [];
const configuration = JSON.parse(readFileSync("firebase.json", "utf8"));

console.log(`Node ${process.version}`);
const java = spawnSync("java", ["-version"], { encoding: "utf8" });
if (java.status !== 0) errors.push("Java cannot start");
else console.log(java.stderr.trim());

try {
  const cli = JSON.parse(readFileSync("node_modules/firebase-tools/package.json", "utf8"));
  console.log(`Firebase CLI ${cli.version}`);
  const jsonPointer = require.resolve("json-ptr", { paths: [require.resolve("exegesis")] });
  readFileSync(jsonPointer);
  require("exegesis");
  console.log("exegesis and json-ptr are readable and loadable");
} catch (error) {
  errors.push(`Dependency load: ${error.code ?? error.message}`);
}

for (const [service, expectedPort] of Object.entries({ firestore: 8080, auth: 9099, storage: 9199 })) {
  const emulator = configuration.emulators?.[service];
  if (emulator?.host !== "127.0.0.1" || emulator.port !== expectedPort) {
    errors.push(`Unexpected ${service} endpoint`);
    continue;
  }
  await new Promise((resolve) => {
    const server = createServer();
    server.once("error", (error) => {
      errors.push(`${service} port ${expectedPort}: ${error.code}`);
      resolve();
    });
    server.listen(expectedPort, "127.0.0.1", () => server.close(resolve));
  });
}

if (configuration.firestore?.edition !== configuration.emulators?.firestore?.edition) {
  errors.push("Firestore edition differs between database and emulator configuration");
}
console.log("Test commands must use --project demo-group-buy and browser emulator mode.");
for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;

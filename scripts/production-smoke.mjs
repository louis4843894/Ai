import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";

const port = 3200;
const host = "127.0.0.1";
const probe = createServer();
await new Promise((resolve, reject) => {
  probe.once("error", reject);
  probe.listen(port, host, () => probe.close(resolve));
});
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", host, "--port", String(port)], { stdio: "inherit" });
const base = `http://${host}:${port}`;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited ${server.exitCode}`);
    try { ready = (await fetch(base, { signal: AbortSignal.timeout(1000) })).ok; } catch { /* startup retry */ }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error("Production server did not become ready");
  for (const route of ["/", "/groups/smoke-test", "/g/smoke-test", "/orders/smoke-test/invalid-token"]) {
    const response = await fetch(`${base}${route}`, { signal: AbortSignal.timeout(10_000) });
    console.log(`${route} HTTP ${response.status}`);
    if (response.status !== 200) throw new Error(`Unexpected response at ${route}`);
    if (response.headers.get("x-frame-options") !== "DENY") throw new Error(`Other sites can frame ${route}`);
    if (route !== "/" && !response.headers.get("x-robots-tag")?.includes("noindex")) throw new Error(`Search engines can index ${route}`);
  }
} finally {
  if (server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}

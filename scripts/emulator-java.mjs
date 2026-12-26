import { spawnSync } from "node:child_process";
import { readdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";

const windows = process.platform === "win32";
const binary = windows ? "java.exe" : "java";

function versionOf(executable, env) {
  const run = spawnSync(executable, ["-Duser.language=en", "-version"], {
    env, encoding: "utf8", windowsHide: true, timeout: 10000,
  });
  if (run.status !== 0) return;
  const version = /^(?:openjdk|java) version "(\d[\d.+_-]*[a-zA-Z0-9.-]*)"/m.exec(run.stderr + "\n" + run.stdout)?.[1];
  if (version && Number.parseInt(version, 10) >= 25) return version;
}

function directories(parent, pattern) {
  try {
    return readdirSync(parent, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && pattern.test(entry.name))
      .map((entry) => join(parent, entry.name))
      .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  } catch {
    return [];
  }
}

function* fallbackHomes() {
  const home = process.env.JAVA_HOME?.trim().replace(/^"(.*)"$/, "$1");
  if (home && isAbsolute(home)) yield { home, source: "JAVA_HOME" };
  if (!windows || process.env.CI || !/^[A-Za-z]:\\/.test(homedir())) return;

  // Only the bundled Windows x64 runtime of the standard Red Hat Java extension.
  const root = join(homedir(), ".vscode", "extensions");
  for (const extension of directories(root, /^redhat\.java-\d+\.\d+\.\d+-win32-x64$/)) {
    for (const home of directories(join(extension, "jre"), /^\d+\.\d+\.\d+\.\d+-win32-x86_64$/)) {
      const candidate = join(home, "bin", binary);
      try {
        if (realpathSync.native(candidate).toLowerCase() !== candidate.toLowerCase()) continue;
      } catch {
        continue;
      }
      yield { home, source: "Red Hat Java for VS Code" };
    }
  }
}

export function emulatorJava() {
  const current = versionOf(binary, process.env);
  if (current) return { version: current, source: "PATH", env: process.env };
  const pathKey = windows ? Object.keys(process.env).find((key) => key.toUpperCase() === "PATH") ?? "PATH" : "PATH";
  for (const { home, source } of fallbackHomes()) {
    const bin = join(home, "bin");
    const env = { ...process.env, JAVA_HOME: home, [pathKey]: bin + delimiter + (process.env[pathKey] ?? "") };
    const version = versionOf(join(bin, binary), env);
    // Firebase CLI probes "java" on PATH before consulting JAVA_HOME.
    if (version && versionOf(binary, env) === version) return { version, source, env };
  }
  throw new Error("Firebase CLI 16 requires Java 25 or newer on PATH or in JAVA_HOME.");
}

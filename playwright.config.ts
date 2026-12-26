import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

function getChromiumExecutablePath(): string | undefined {
  const configuredPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (configuredPath) return configuredPath;
  if (process.platform !== "win32") return undefined;

  const installationRoots = [
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
    process.env.LOCALAPPDATA,
  ].filter((root): root is string => Boolean(root));

  return installationRoots
    .map((root) => join(root, "Google", "Chrome", "Application", "chrome.exe"))
    .find(existsSync);
}

const executablePath = getChromiumExecutablePath();

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./.next/playwright-test-results",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // CI also publishes each failure as a public annotation, readable without the job log.
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    ...devices["Desktop Chrome"],
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      // Test credentials and all Firebase endpoints are isolated from production.
      GROUP_BUY_E2E: "1",
      // Empty values override .env.local so tests never call paid AI services.
      GEMINI_API_KEY: "",
      GROQ_API_KEY: "",
      GROQ_MODEL: "",
      NEXT_PUBLIC_GROUP_BUY_EMULATOR: "1",
      NEXT_PUBLIC_FIREBASE_API_KEY: "playwright-emulator-key",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "localhost",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-group-buy",
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-group-buy.appspot.com",
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "0",
      NEXT_PUBLIC_FIREBASE_APP_ID: "1:0:web:playwright",
    },
  },
});

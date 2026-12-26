// Read-only readiness check of the real Firebase project. It never signs in,
// creates accounts, writes documents, deploys, or prints configuration values.
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const project = "ai-deta-464d4";
const database = "group-buy";
const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
if (!key || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== project || process.env.NEXT_PUBLIC_GROUP_BUY_EMULATOR === "1") {
  throw new Error(`Set the public Web App settings for ${project} in .env.local, without emulator mode.`);
}

async function request(label, url, body) {
  try {
    const response = await fetch(`${url}?key=${encodeURIComponent(key)}`, {
      ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15_000),
    });
    return { status: response.status, data: await response.json() };
  } catch (error) {
    // The URL contains the key, so report only the error name.
    throw new Error(`${label}: request failed (${error.name})`);
  }
}

const results = [];
const record = (ok, name, detail) => results.push({ ok, name, detail });
const identity = "https://identitytoolkit.googleapis.com/v1/accounts";
const disabled = /OPERATION_NOT_ALLOWED|PASSWORD_LOGIN_DISABLED|CONFIGURATION_NOT_FOUND/;

const config = await request("Auth config", "https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig");
for (const domain of ["localhost", "group-buy-steel.vercel.app"]) {
  const listed = config.data.authorizedDomains?.includes(domain) === true;
  record(listed, `${domain} authorized`, listed ? "listed" : `not listed, HTTP ${config.status}`);
}

const google = await request("Google provider", `${identity}:createAuthUri`, { providerId: "google.com", continueUri: "http://localhost:3000" });
const googleError = google.data.error?.message ?? "";
record(google.status === 200, "Google sign-in", google.status === 200 ? "enabled" : disabled.test(googleError) ? "disabled in Console" : `unknown, HTTP ${google.status}`);

// A reserved example.com address cannot belong to a member. Rejection of the
// credentials proves that the provider is enabled without creating a user.
const password = await request("Email provider", `${identity}:signInWithPassword`, { email: "no-such-user@example.com", password: "not-a-real-password" });
const passwordError = password.data.error?.message ?? "";
const passwordEnabled = /^(?:INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND|INVALID_PASSWORD)/.test(passwordError);
record(passwordEnabled, "Email/password sign-in", passwordEnabled ? "enabled" : disabled.test(passwordError) ? "disabled in Console" : `unknown, HTTP ${password.status}`);

// Current rules allow a lookup of a missing order (404) so checkout can retry.
// The 2026-11-16 deployment rejects the same lookup (403).
const order = await request("Firestore rules", `https://firestore.googleapis.com/v1/projects/${project}/databases/${database}/documents/groups/readonly-probe/orders/${"0".repeat(32)}`);
const missingDatabase = order.status === 404 && /database/i.test(order.data.error?.message ?? "") && /does not exist/.test(order.data.error?.message ?? "");
record(order.status === 404 && !missingDatabase, `Firestore "${database}" order rules`,
  missingDatabase ? "database missing" : order.status === 404 ? "order lookup matches the repository" : order.status === 403 ? "outdated: deployed rules differ from the repository" : `unknown, HTTP ${order.status}`);

for (const { ok, name, detail } of results) console.log(`${ok ? "OK  " : "TODO"} ${name}: ${detail}`);
console.log("Not checked: Storage rules, stored data and the actual Google consent screen.");
if (results.some(({ ok }) => !ok)) process.exitCode = 1;

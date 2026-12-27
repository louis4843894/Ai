import { handleProductPhoto } from "@/lib/ai/product-photo";
import { createRateLimiter, respond } from "@/lib/ai/request-guard";

export const maxDuration = 30;

const limiter = createRateLimiter(10, 60_000);

// Firebase validates the ID token. This avoids adding Admin credentials.
async function verifyUser(idToken: string): Promise<string | null> {
  const service = process.env.NEXT_PUBLIC_GROUP_BUY_EMULATOR === "1"
    ? "http://127.0.0.1:9099/identitytoolkit.googleapis.com"
    : "https://identitytoolkit.googleapis.com";
  const response = await fetch(`${service}/v1/accounts:lookup?key=${encodeURIComponent(process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "")}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return null;
  const data = await response.json() as { users?: Array<{ localId?: string }> };
  return data.users?.[0]?.localId ?? null;
}

export async function POST(request: Request) {
  return respond(() => handleProductPhoto(request, {
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
    limiter,
    verifyUser,
  }));
}

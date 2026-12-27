// Shared protection for public AI endpoints. Limits are per server instance, so
// they reduce accidental and casual abuse. Provider quotas remain the hard cap.
export class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export interface RateLimiter {
  take(key: string): boolean;
}

export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    take(key) {
      const time = now();
      const current = windows.get(key);
      if (current && time - current.start < windowMs) {
        current.count += 1;
        return current.count <= limit;
      }
      if (windows.size >= 5_000) {
        for (const [id, entry] of windows) if (time - entry.start >= windowMs) windows.delete(id);
        if (windows.size >= 5_000) return false;
      }
      windows.set(key, { start: time, count: 1 });
      return true;
    },
  };
}

export function requireSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  let originHost = "";
  try {
    originHost = origin ? new URL(origin).host : "";
  } catch { /* malformed origins are rejected below */ }
  if (!host || originHost !== host) throw new RequestError(403, "請從團購網站操作。");
}

export function clientAddress(request: Request): string {
  return request.headers.get("x-real-ip")
    ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim()
    ?? "unknown";
}

export async function respond(action: () => Promise<unknown>): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(await action(), { headers });
  } catch (error) {
    if (error instanceof RequestError) return Response.json({ error: error.message }, { status: error.status, headers });
    // Provider payloads may echo prompts or key details, so log the type only.
    console.error("AI request failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "AI 服務暫時無法使用，請稍後再試。" }, { status: 502, headers });
  }
}

/** Ends before the routes' maxDuration of 30 seconds, so a slow service still gets a clear answer. */
export const startTimeLimit = () => AbortSignal.timeout(25_000);

export async function callProvider(fetcher: typeof fetch, url: string, headers: Record<string, string>, body: unknown, signal = startTimeLimit()): Promise<unknown> {
  const send = () => fetcher(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal,
  });
  let response = await send();
  // Providers answer 503 during short demand spikes. Two short retries usually pass.
  for (const delay of [800, 1600]) {
    if (response.status !== 503) break;
    await new Promise((resolve) => setTimeout(resolve, delay));
    response = await send();
  }
  if (response.status === 429) throw new RequestError(429, "AI 使用量已達上限，請稍後再試。");
  if (!response.ok) {
    console.error("AI provider status:", response.status);
    throw new RequestError(502, "AI 服務暫時無法使用，請稍後再試。");
  }
  return response.json();
}

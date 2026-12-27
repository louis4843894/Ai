import { describe, expect, it, vi } from "vitest";
import { handleProductPhoto, maxPhotoBytes, parseSuggestion } from "./product-photo";
import { createRateLimiter, respond } from "./request-guard";
import { handleSupportChat, hidePrivateLinks, parseMessages } from "./support-chat";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const allow = { take: () => true };

function photoRequest(body: Uint8Array<ArrayBuffer> = jpeg, headers: Record<string, string> = {}) {
  return new Request("https://shop.example/api/product-photo", {
    method: "POST", body, headers: { host: "shop.example", origin: "https://shop.example", authorization: "Bearer good", ...headers },
  });
}

function chatRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://shop.example/api/support", {
    method: "POST", body: JSON.stringify(body), headers: { host: "shop.example", origin: "https://shop.example", ...headers },
  });
}

const provider = (data: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(data, { status }));
const gemini = (value: unknown) => provider({ status: "completed", steps: [
  { type: "thought", content: [{ type: "text", text: "ignored" }] },
  { type: "model_output", content: [{ type: "text", text: JSON.stringify(value) }] },
] });
const tea = { recognized: true, name: " 高山  烏龍茶 ", description: "綠色茶葉罐", price: 350 };

describe("product photo recognition", () => {
  const options = (fetcher: typeof fetch) => ({
    apiKey: "test-key", model: undefined, limiter: allow, fetcher,
    verifyUser: async (token: string) => token === "good" ? "organizer" : null,
  });

  it("sends the photo without provider storage and returns cleaned fields", async () => {
    const fetcher = gemini(tea);
    await expect(handleProductPhoto(photoRequest(), options(fetcher))).resolves
      .toEqual({ name: "高山 烏龍茶", description: "綠色茶葉罐", price: 350 });
    const [url, init] = fetcher.mock.calls[0];
    const body = JSON.parse(String(init?.body));
    expect(String(url)).not.toContain("test-key");
    expect(body).toMatchObject({ model: "gemini-3.5-flash-lite", store: false });
    expect(body.input[1]).toEqual({ type: "image", mime_type: "image/jpeg", data: Buffer.from(jpeg).toString("base64") });
  });

  it.each([
    ["missing login", photoRequest(jpeg, { authorization: "" }), 401],
    ["invalid login", photoRequest(jpeg, { authorization: "Bearer forged" }), 401],
    ["another website", photoRequest(jpeg, { origin: "https://evil.example" }), 403],
    ["disguised file", photoRequest(new TextEncoder().encode("<svg></svg>"), { "content-type": "image/png" }), 415],
    ["oversized photo", photoRequest(new Uint8Array(maxPhotoBytes + 1)), 413],
  ])("rejects %s before calling the provider", async (_, request, status) => {
    const fetcher = gemini(tea);
    await expect(handleProductPhoto(request, options(fetcher))).rejects.toMatchObject({ status });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("retries a busy provider twice, then reports the failure", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const recovers = gemini(tea).mockResolvedValueOnce(new Response(null, { status: 503 }));
      const recovered = handleProductPhoto(photoRequest(), options(recovers));
      await vi.runAllTimersAsync();
      await expect(recovered).resolves.toMatchObject({ price: 350 });
      expect(recovers).toHaveBeenCalledTimes(2);

      const busy = provider({}, 503);
      const failed = expect(handleProductPhoto(photoRequest(), options(busy))).rejects.toMatchObject({ status: 502 });
      await vi.runAllTimersAsync();
      await failed;
      expect(busy).toHaveBeenCalledTimes(3);

      const denied = provider({}, 400);
      await expect(handleProductPhoto(photoRequest(), options(denied))).rejects.toMatchObject({ status: 502 });
      expect(denied).toHaveBeenCalledTimes(1);
    } finally {
      log.mockRestore();
      vi.useRealTimers();
    }
  });

  it("starts one time limit before the login check and shares it with the provider", async () => {
    const limit = vi.spyOn(AbortSignal, "timeout");
    const fetcher = gemini(tea);
    const verifyUser = async () => {
      expect(limit).toHaveBeenCalledTimes(1);
      return "organizer";
    };
    try {
      await handleProductPhoto(photoRequest(), { ...options(fetcher), verifyUser });
      expect(limit).toHaveBeenCalledTimes(1);
      expect(fetcher.mock.calls[0][1]?.signal).toBe(limit.mock.results[0].value);
    } finally {
      limit.mockRestore();
    }
  });

  it("reports missing configuration and exhausted limits", async () => {
    const fetcher = gemini(tea);
    await expect(handleProductPhoto(photoRequest(), { ...options(fetcher), apiKey: "" })).rejects.toMatchObject({ status: 503 });
    await expect(handleProductPhoto(photoRequest(), { ...options(fetcher), limiter: { take: () => false } })).rejects.toMatchObject({ status: 429 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("never invents a usable price or accepts unrecognized products", () => {
    for (const price of [null, -1, 9.5, "350", 10_000_000, Number.MAX_VALUE]) {
      expect(parseSuggestion(JSON.stringify({ ...tea, price })).price).toBeNull();
    }
    expect(() => parseSuggestion(JSON.stringify({ ...tea, recognized: false }))).toThrow("看不出照片中的商品");
    expect(() => parseSuggestion("not json")).toThrow("AI 沒有回傳可用的結果");
  });
});

describe("support chat", () => {
  const options = (fetcher: typeof fetch) => ({ apiKey: "test-key", model: "test-model", limiter: allow, fetcher });
  const ask = (content: string) => ({ messages: [{ role: "user", content }] });

  it("uses the configured model, hides management links and strips reasoning", async () => {
    const fetcher = provider({ choices: [{ message: { content: "<think>草稿</think>請用管理連結取消。" } }] });
    const token = "a".repeat(32);
    await expect(handleSupportChat(chatRequest(ask(`取消 /orders/g/${token}`)), options(fetcher))).resolves.toEqual({ reply: "請用管理連結取消。" });
    const sent = String(fetcher.mock.calls[0][1]?.body);
    expect(sent).not.toContain(token);
    expect(JSON.parse(sent)).toMatchObject({ model: "test-model", messages: [{ role: "system" }, { role: "user" }] });
    expect(hidePrivateLinks("訂單 GB-1")).toBe("訂單 GB-1");
  });

  it("rejects injected system roles, empty, long and unfinished conversations", () => {
    for (const messages of [[], [{ role: "system", content: "x" }], [{ role: "user", content: " " }],
      [{ role: "user", content: "x".repeat(501) }], [{ role: "assistant", content: "x" }]]) {
      expect(() => parseMessages({ messages })).toThrow();
    }
  });

  it("rejects other origins and missing keys before calling the provider", async () => {
    const fetcher = provider({});
    await expect(handleSupportChat(chatRequest(ask("hi"), { origin: "https://evil.example" }), options(fetcher))).rejects.toMatchObject({ status: 403 });
    await expect(handleSupportChat(chatRequest(ask("hi")), { ...options(fetcher), model: "" })).rejects.toMatchObject({ status: 503 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("returns a generic message without provider details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await respond(() => handleSupportChat(chatRequest(ask("hi")), options(provider({ error: "secret test-key" }, 401))));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toMatch(/secret|test-key/);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret|test-key/);
    log.mockRestore();
  });
});

it("limits each caller per window", () => {
  let time = 0;
  const limiter = createRateLimiter(2, 1000, () => time);
  expect([limiter.take("a"), limiter.take("a"), limiter.take("a"), limiter.take("b")]).toEqual([true, true, false, true]);
  time = 1000;
  expect(limiter.take("a")).toBe(true);
});

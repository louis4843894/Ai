import { createRateLimiter, respond } from "@/lib/ai/request-guard";
import { handleSupportChat } from "@/lib/ai/support-chat";

export const maxDuration = 30;

const limiter = createRateLimiter(10, 60_000);

export async function POST(request: Request) {
  return respond(() => handleSupportChat(request, {
    apiKey: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL,
    limiter,
  }));
}

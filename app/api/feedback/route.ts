import { originAllowed, clientIp, makeLimiter } from "@/lib/serverGuard";
import { categories } from "@/lib/feedback";
import { email } from "@/lib/publicSite";

const limit = makeLimiter(3, 15);
const response = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(req: Request) {
  if (!req.headers.has("origin") || !originAllowed(req)) return response(403);
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return response(415);
  if (limit(clientIp(req))) return response(429);
  if (!req.body) return response(400);
  const reader = req.body.getReader();
  let raw = "";
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
    if (raw.length > 20000) {
      await reader.cancel();
      return response(413);
    }
  }
  let input;
  try {
    input = JSON.parse(raw + decoder.decode());
  } catch {
    return response(400);
  }
  const { category, message, reply = "" } = input ?? {};
  if (
    !categories.includes(category) ||
    typeof message !== "string" ||
    !message.trim() ||
    message.length > 3000 ||
    typeof reply !== "string" ||
    reply.length > 254 ||
    (reply && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(reply))
  )
    return response(400);
  const { RESEND_API_KEY: key, FEEDBACK_FROM: from } = process.env;
  if (!key || !from) return response(503);
  try {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Mobic AI — " + category,
        reply_to: reply || undefined,
        text: message.trim(),
      }),
      signal: AbortSignal.timeout(8000),
    });
    return response(result.ok ? 204 : 502);
  } catch {
    return response(502);
  }
}

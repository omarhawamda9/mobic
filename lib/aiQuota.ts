import { createClient, type Client } from "@libsql/client";
import { cookies } from "next/headers";
import { checkBotId } from "botid/server";
import { createHash, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { clientIp } from "./serverGuard";

const windows = [[60, 12], [3600, 120], [86400, 600]] as const;
let connection: Promise<Client> | undefined;

export async function connect() {
  const url = process.env.TURSO_DATABASE_URL;
  if ((process.env.VERCEL || process.env.NODE_ENV === "production") && (!url || url.startsWith("file:")))
    throw new Error("Shared quota database required");
  const db = createClient({ url: url || "file:mobic-games.db", authToken: process.env.TURSO_AUTH_TOKEN });
  await db.batch([
    "CREATE TABLE IF NOT EXISTS ai_usage (browser_hash TEXT NOT NULL, network_hash TEXT NOT NULL, at_time INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ai_browser_lookup ON ai_usage(browser_hash, at_time)",
    "CREATE INDEX IF NOT EXISTS ai_network ON ai_usage(network_hash, at_time)",
    "CREATE INDEX IF NOT EXISTS ai_usage_expiry ON ai_usage(at_time)",
  ], "write");
  return db;
}

// The read and conditional insert run in a single write transaction, including across instances.
export async function reserve(db: Client, browser: string, network: string, now: number) {
  // Keep the school-wide guard separate from individual rolling allowances.
  const limits = [
    ...windows.map(([duration, max]) => ({ column: "browser_hash", key: browser, duration, max })),
    { column: "network_hash", key: network, duration: 60, max: 600 },
  ];
  // The Nth newest timestamp determines when each full window has a free slot.
  const wait = limits.map(({ column }) =>
    `COALESCE((SELECT at_time FROM ai_usage WHERE ${column} = ?
       ORDER BY at_time DESC LIMIT 1 OFFSET ?) + ? - ?, 0)`
  ).join(", ");
  const args = limits.flatMap(({ key, duration, max }) => [key, max - 1, duration, now]);
  const [, prior, inserted] = await db.batch([
    { sql: "DELETE FROM ai_usage WHERE at_time <= ?", args: [now - 86400] },
    { sql: `SELECT MAX(0, ${wait}) AS retry`, args },
    {
      sql: `INSERT INTO ai_usage(browser_hash, network_hash, at_time)
        SELECT ?, ?, ? WHERE MAX(0, ${wait}) = 0`,
      args: [browser, network, now, ...args],
    },
  ], "write");
  if (inserted.rowsAffected === 1) return 0;
  return Math.max(1, Number(prior.rows[0].retry));
}

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function aiQuota(req: Request) {
  try {
    if ((await checkBotId()).isBot) return "bot";
    const ip = process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for")?.trim() : clientIp(req);
    if (!ip || (process.env.VERCEL && !isIP(ip))) return null;

    // Anonymous browsers share a private first-party cookie across tabs. Clearing it
    // starts a new allowance, so BotID and the network guard apply independently.
    const jar = await cookies();
    const name = process.env.VERCEL ? "__Host-mobic-ai" : "mobic-ai";
    let id = jar.get(name)?.value;
    if (!id || !/^[a-f0-9-]{36}$/.test(id)) {
      id = randomUUID();
      jar.set(name, id, {
        httpOnly: true, sameSite: "strict", secure: !!process.env.VERCEL, path: "/", maxAge: 86400,
      });
    }
    connection ??= connect().catch(error => { connection = undefined; throw error; });
    return await reserve(await connection, digest(id), digest(ip), Math.floor(Date.now() / 1000));
  } catch {
    console.error("AI request verification unavailable");
    return null;
  }
}

// Enforce the byte limit even when the request has no Content-Length.
export async function readAIRequest(req: Request): Promise<any> {
  const max = 4_000_000;
  if (Number(req.headers.get("content-length")) > max) throw new RangeError();
  if (!req.body) throw new SyntaxError();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      void reader.cancel().catch(() => {});
      throw new RangeError();
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

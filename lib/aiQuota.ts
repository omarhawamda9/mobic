import { createClient, type Client } from "@libsql/client";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { clientIp } from "./serverGuard";

const windows = [[60, 12], [3600, 15], [86400, 80]] as const;
let connection: Promise<Client> | undefined;

async function connect() {
  const url = process.env.TURSO_DATABASE_URL;
  if ((process.env.VERCEL || process.env.NODE_ENV === "production") && (!url || url.startsWith("file:")))
    throw new Error("Shared quota database required");
  const db = createClient({ url: url || "file:mobic-games.db", authToken: process.env.TURSO_AUTH_TOKEN });
  await db.batch([
    "CREATE TABLE IF NOT EXISTS ai_hits (ip_hash TEXT NOT NULL, at_time INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ai_lookup ON ai_hits(ip_hash, at_time)",
    "CREATE INDEX IF NOT EXISTS ai_expiry ON ai_hits(at_time)",
  ], "write");
  return db;
}

// The read and conditional insert run in a single write transaction, including across instances.
export async function reserve(db: Client, key: string, now: number) {
  const [, prior, inserted] = await db.batch([
    { sql: "DELETE FROM ai_hits WHERE at_time <= ?", args: [now - 86400] },
    { sql: "SELECT at_time FROM ai_hits WHERE ip_hash = ? ORDER BY at_time DESC", args: [key] },
    {
      sql: `INSERT INTO ai_hits(ip_hash, at_time)
        SELECT ?, ? WHERE ${windows.map(() =>
          "(SELECT COUNT(*) FROM ai_hits WHERE ip_hash = ? AND at_time > ?) < ?"
        ).join(" AND ")}`,
      args: [key, now, ...windows.flatMap(([seconds, max]) => [key, now - seconds, max])],
    },
  ], "write");
  if (inserted.rowsAffected === 1) return 0;
  return Math.max(1, ...windows.map(([seconds, max]) =>
    prior.rows.length < max ? 0 : Number(prior.rows[max - 1].at_time) + seconds - now));
}

export async function aiQuota(req: Request) {
  try {
    const ip = process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for")?.trim() : clientIp(req);
    if (!ip || (process.env.VERCEL && !isIP(ip))) return null;
    const key = createHash("sha256").update(ip).digest("hex");
    connection ??= connect().catch(error => { connection = undefined; throw error; });
    return await reserve(await connection, key, Math.floor(Date.now() / 1000));
  } catch {
    console.error("AI quota database unavailable");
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

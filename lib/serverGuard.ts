/**
 * Abuse guard for the AI routes: an origin allow-list and a per-IP rate limit.
 * Counters are kept in memory, so on serverless hosting each instance counts separately;
 * treat this as a speed bump, not a guarantee. Put a shared store (or the host's rate limiting) in front before a public launch.
 */
const ALLOWED_ORIGIN_FRAGMENTS = ["mobicai", "vercel.app", "localhost"] as const;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;

export const originAllowed = (req: Request): boolean => {
  const origin = req.headers.get("origin");
  return !origin || ALLOWED_ORIGIN_FRAGMENTS.some((f) => origin.toLowerCase().includes(f));
};

export const clientIp = (req: Request): string => {
  const first = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first || req.headers.get("x-real-ip")?.trim() || "unknown";
};

export function makeLimiter(perMinute: number, perDay: number) {
  const hits = new Map<string, number[]>();
  let lastSweep = 0;
  return function check(key: string, now = Date.now()): number {
    if (now - lastSweep > MINUTE_MS || hits.size > 5000) {
      lastSweep = now;
      for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] >= DAY_MS) hits.delete(k);
    }
    const mine = (hits.get(key) ?? []).filter((t) => now - t < DAY_MS);
    if (mine.length >= perDay) {
      hits.set(key, mine);
      return Math.max(1, Math.ceil((mine[0] + DAY_MS - now) / 1000));
    }
    const recent = mine.filter((t) => now - t < MINUTE_MS);
    if (recent.length >= perMinute) {
      hits.set(key, mine);
      return Math.max(1, Math.ceil((recent[0] + MINUTE_MS - now) / 1000));
    }
    mine.push(now);
    hits.set(key, mine);
    return 0;
  };
}

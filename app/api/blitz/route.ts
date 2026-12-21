import { MODES, SCENES, scoreRun, validName } from "@/lib/blitz";
import { gameDB, gameReply, gameRequest, identity } from "@/lib/gameServer";
import { clientIp, makeLimiter } from "@/lib/serverGuard";

const limit = makeLimiter(60, 3000);

export async function POST(req: Request) {
  if (!gameRequest(req)) return gameReply({}, 403);
  if (limit(clientIp(req))) return gameReply({}, 429);
  if (Number(req.headers.get("content-length")) > 256000) return gameReply({}, 413);
  const { action, scene, mode, key, name, attempts } = await req.json().catch(() => null) ?? {};
  const player = identity(key);
  if (action !== "list" && !player) return gameReply({}, 400);
  try {
    if (action === "remove") {
      await (await gameDB()).execute({ sql: "DELETE FROM blitz WHERE player=?", args: [player] });
      return gameReply({ removed: true });
    }
    if (!SCENES.includes(scene) || !MODES.includes(mode)) return gameReply({}, 400);
    const db = await gameDB();
    if (action === "join") {
      if (!validName(name)) return gameReply({}, 400);
      // Membership spans all boards. NULL distinguishes an unplayed round from a real zero.
      const entries = SCENES.flatMap(subject => MODES.map(kind => [player, subject, kind, name]));
      await db.execute({
        sql: `INSERT INTO blitz(player,scene,mode,name,score,streak)
              VALUES ${entries.map(() => "(?,?,?,?,NULL,0)").join(",")}
              ON CONFLICT(player,scene,mode) DO NOTHING`,
        args: entries.flat(),
      });
    } else if (action === "submit") {
      if (!validName(name) || !Array.isArray(attempts) || attempts.length > 5000) return gameReply({}, 400);
      const run = scoreRun(scene, mode, attempts);
      if (!run) return gameReply({}, 400);
      await db.execute({
        sql: `INSERT INTO blitz(player,scene,mode,name,score,streak) VALUES(?,?,?,?,?,?)
              ON CONFLICT(player,scene,mode) DO UPDATE SET
                name=excluded.name, score=excluded.score, streak=excluded.streak
              WHERE blitz.score IS NULL OR excluded.score > blitz.score`,
        args: [player, scene, mode, name, run.score, run.streak],
      });
    } else if (action !== "list") return gameReply({}, 400);
    const result = await db.execute({
      sql: `WITH ranked AS (
              SELECT name,score,streak,player=? AS mine,
                row_number() OVER (ORDER BY score DESC, streak DESC, rowid) AS place
              FROM blitz WHERE scene=? AND mode=?
            ) SELECT * FROM ranked WHERE place<=10 OR mine ORDER BY place`,
      args: [player, scene, mode],
    });
    return gameReply({ rows: result.rows });
  } catch {
    return gameReply({ error: "The shared board is unavailable." }, 503);
  }
}

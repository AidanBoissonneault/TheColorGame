import { Hono } from "hono";
import { z } from "zod";
import { isGame } from "@byaidan/platform/contracts";
import { assertSameOrigin, readJson } from "./lib/input";
import { checkLobbyRateLimit } from "./repositories/rate-limit";
import { rules } from "./games/registry";

const username = z.string().regex(/^[a-z0-9_]{3,20}$/i);
const contacts = `WITH contacts AS (
  SELECT recipient AS id, CASE WHEN accepted THEN 'friends' ELSE 'sent' END AS status
    FROM friendships WHERE sender = ?1
  UNION ALL
  SELECT sender, CASE WHEN accepted THEN 'friends' ELSE 'received' END
    FROM friendships WHERE recipient = ?1
)`;

export function friendRoutes(identity: (env: Env, request: Request) => Promise<string | null>) {
  const app = new Hono<{ Bindings: Env; Variables: { user: string } }>();
  app.use("*", async (c, next) => {
    const user = await identity(c.env, c.req.raw);
    if (!user) return c.json({ message: "Sign in first." }, 401);
    c.set("user", user);
    await next();
  });
  app.get("/", async c => {
    const query = c.req.query("q");
    const user = c.get("user");
    if (query !== undefined) {
      if (!username.safeParse(query).success) return c.json({ message: "Enter at least three username characters." }, 400);
      await checkLobbyRateLimit(c.env.DB, c.req.raw);
    }
    const rows = await c.env.DB.prepare(contacts + `
      SELECT p.name, p.username, i.icon, coalesce(status, 'none') AS status
      FROM profiles p ${query ? "LEFT JOIN" : "JOIN"} contacts ON p.userId = contacts.id
      LEFT JOIN profile_icons i ON i.user_id=p.userId
      ${query ? "WHERE p.userId <> ?1 AND p.username LIKE ?2 ESCAPE '!'" : ""}
      ORDER BY p.username ${query ? "LIMIT 15" : ""}`)
      .bind(user, ...(query ? [query.replaceAll("_", "!_") + "%"] : [])).all();
    return c.json(rows.results);
  });
  app.post("/", async c => {
    assertSameOrigin(c.req.raw);
    await checkLobbyRateLimit(c.env.DB, c.req.raw);
    const parsed = z.object({ username, action: z.enum(["request", "accept", "decline", "cancel", "remove"]) })
      .safeParse(await readJson(c.req.raw));
    if (!parsed.success) return c.json({ message: "Invalid friend request." }, 400);
    const user = c.get("user");
    const other = await c.env.DB.prepare("SELECT userId FROM profiles WHERE username = ?")
      .bind(parsed.data.username).first<string>("userId");
    if (!other || other === user) return c.json({ message: "Choose another player." }, 400);
    const statements = {
      request: "INSERT INTO friendships(sender,recipient) SELECT userId, ?2 FROM profiles WHERE userId=?1 ON CONFLICT DO NOTHING",
      accept: "UPDATE friendships SET accepted=1 WHERE recipient=?1 AND sender=?2 AND accepted=0",
      decline: "DELETE FROM friendships WHERE recipient=?1 AND sender=?2 AND accepted=0",
      cancel: "DELETE FROM friendships WHERE sender=?1 AND recipient=?2 AND accepted=0",
      remove: "DELETE FROM friendships WHERE accepted=1 AND ((sender=?1 AND recipient=?2) OR (sender=?2 AND recipient=?1))",
    };
    const result = await c.env.DB.prepare(statements[parsed.data.action]).bind(user, other).run();
    if (!result.meta.changes) return c.json({ message: "Friend list changed. Refresh and try again." }, 409);
    return c.json({ ok: true });
  });
  app.get("/rooms/:game", async c => {
    const game = c.req.param("game");
    if (!isGame(game)) return c.json({ message: "Unknown game." }, 404);
    const rows = await c.env.DB.prepare(contacts + `
      SELECT DISTINCT p.username, r.code, r.phase,
        (SELECT count(*) FROM room_players seats WHERE seats.room_id=r.id AND seats.eliminated=0) AS seats
      FROM contacts f JOIN profiles p ON p.userId=f.id
      JOIN players s ON s.user_id=f.id JOIN room_players rp ON rp.player_id=s.id
      JOIN rooms r ON r.id=rp.room_id
      WHERE f.status='friends' AND r.game_id=?2 AND r.expires_at>?3
        AND r.phase <> 'finished' AND (r.phase <> 'lobby' OR rp.eliminated=0)
      ORDER BY r.code, p.username`).bind(c.get("user"), game, Date.now())
      .all<{ username: string; code: string; phase: string; seats: number }>();
    return c.json(rows.results.map(({ username, code, phase, seats }) => ({
      username, code, status: phase !== "lobby" ? "Playing" : seats >= rules[game].maxPlayers ? "Full" : "In lobby",
    })));
  });
  return app;
}

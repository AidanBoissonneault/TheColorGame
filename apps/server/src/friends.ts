import { Hono } from "hono";
import { z } from "zod";
import { isGame } from "@byaidan/sdk/contracts";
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
      SELECT p.name, p.username, i.icon, coalesce(status, 'none') AS status,
        a.last_seen AS lastSeen, r.code, r.game_id AS game, r.phase,
        (SELECT json_group_array(json_object('game', game_id, 'played', played, 'wins', wins))
          FROM game_stats WHERE user_id=contacts.id AND contacts.status='friends') AS stats
      FROM profiles p ${query ? "LEFT JOIN" : "JOIN"} contacts ON p.userId = contacts.id
      LEFT JOIN profile_icons i ON i.user_id=p.userId
      LEFT JOIN presence a ON contacts.status='friends' AND a.user_id=p.userId
      LEFT JOIN rooms r ON r.code=a.room_code AND a.room_seen > ?3 - 75000
        AND r.expires_at > ?3 AND r.phase <> 'finished'
        AND EXISTS (SELECT 1 FROM room_players rp JOIN players s ON s.id=rp.player_id
          WHERE rp.room_id=r.id AND s.user_id=p.userId AND (r.phase <> 'lobby' OR rp.eliminated=0))
      ${query ? "WHERE p.userId <> ?1 AND p.username LIKE ?2 ESCAPE '!'" : ""}
      ORDER BY p.username ${query ? "LIMIT 15" : ""}`)
      .bind(user, query ? query.replaceAll("_", "!_") + "%" : null, Date.now())
      .all<{ name: string; username: string; icon: string | null; status: string; stats: string; lastSeen: number | null }>();
    return c.json(rows.results.map(({ stats, lastSeen, ...row }) => {
      if (row.status !== "friends") {
        const { name, username, icon, status } = row;
        return { name, username, icon, status };
      }
      return { ...row, stats: JSON.parse(stats), lastSeen, online: !!lastSeen && Date.now() - lastSeen < 75000 };
    }));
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
  app.post("/invites", async c => {
    assertSameOrigin(c.req.raw);
    await checkLobbyRateLimit(c.env.DB, c.req.raw);
    const parsed = z.object({ username, code: z.string().regex(/^[A-Z]{3}$/) })
      .safeParse(await readJson(c.req.raw));
    if (!parsed.success) return c.json({ message: "Invalid invitation." }, 400);
    const result = await c.env.DB.prepare(`
      UPDATE friendships SET invite_room=r.id, invited_by=?1, invited_at=?4
      FROM profiles p, rooms r
      WHERE accepted=1 AND p.username=?2 AND r.code=?3 AND r.phase='lobby' AND r.expires_at>?4
        AND ((sender=?1 AND recipient=p.userId) OR (recipient=?1 AND sender=p.userId))
        AND EXISTS (SELECT 1 FROM room_players rp JOIN players s ON s.id=rp.player_id
          WHERE rp.room_id=r.id AND rp.eliminated=0 AND s.user_id=?1)
        AND NOT EXISTS (SELECT 1 FROM room_players rp JOIN players s ON s.id=rp.player_id
          WHERE rp.room_id=r.id AND rp.eliminated=0 AND s.user_id=p.userId)
    `).bind(c.get("user"), parsed.data.username, parsed.data.code, Date.now()).run();
    if (!result.meta.changes) return c.json({ message: "This friend or lobby is unavailable." }, 409);
    return c.json({ ok: true });
  });
  app.get("/invites", async c => {
    const rows = await c.env.DB.prepare(`
      SELECT p.username, r.code, r.game_id AS game, f.invited_at AS sent
      FROM friendships f JOIN profiles p ON p.userId=f.invited_by
      JOIN rooms r ON r.id=f.invite_room
      WHERE f.accepted=1 AND (f.sender=?1 OR f.recipient=?1) AND f.invited_by<>?1
        AND f.invited_at>?2-600000 AND r.phase='lobby' AND r.expires_at>?2
        AND EXISTS (SELECT 1 FROM room_players rp JOIN players s ON s.id=rp.player_id
          WHERE rp.room_id=r.id AND rp.eliminated=0 AND s.user_id=f.invited_by)
        AND NOT EXISTS (SELECT 1 FROM room_players rp JOIN players s ON s.id=rp.player_id
          WHERE rp.room_id=r.id AND rp.eliminated=0 AND s.user_id=?1)
      ORDER BY f.invited_at DESC
    `).bind(c.get("user"), Date.now()).all();
    return c.json(rows.results);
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

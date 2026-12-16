import { WorkerEntrypoint } from "cloudflare:workers";
import { Hono } from "hono";
import { auth } from "./auth";

declare global {
  interface Env {
    SOS_OWNER?: string;
  }
}
async function digest(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function check(env: Env, sid: string) {
  let owner = env.SOS_OWNER;
  if (!owner && env.SOS_ORIGIN) {
    owner =
      (await env.DB.prepare(
        "SELECT user_id FROM sos_owner WHERE singleton=1",
      ).first<string>("user_id")) || undefined;
    if (!owner && env.SOS_OWNER_EMAIL) {
      const row = await env.DB.prepare(
        "INSERT OR IGNORE INTO sos_owner SELECT 1,u.id FROM user u JOIN profiles p ON u.id=p.userId WHERE p.username='aidan' AND u.emailVerified=1 AND lower(u.email)=? RETURNING user_id",
      )
        .bind(env.SOS_OWNER_EMAIL.trim().toLowerCase())
        .first<{ user_id: string }>();
      owner = row?.user_id;
    }
  }
  if (!owner || !env.SOS_ORIGIN) return null;
  const row = await env.DB.prepare(
    `SELECT userId FROM session WHERE id=?1 AND expiresAt>?2 AND
 (userId=?3 OR EXISTS(SELECT 1 FROM friendships WHERE accepted=1 AND
 ((sender=userId AND recipient=?3) OR (recipient=userId AND sender=?3))))`,
  )
    .bind(sid, Date.now(), owner)
    .first<{ userId: string }>();
  return row && { id: row.userId, moderator: row.userId === owner };
}
export class SosIdentity extends WorkerEntrypoint<Env> {
  check(sid: string) {
    return check(this.env, sid);
  }
  async redeem(code: string, verifier: string) {
    const row = await this.env.DB.prepare(
      "DELETE FROM sos_handoffs WHERE digest=? AND challenge=? AND expires>? RETURNING session_id",
    )
      .bind(await digest(code), await digest(verifier), Date.now())
      .first<{ session_id: string }>();
    return row && (await check(this.env, row.session_id))
      ? row.session_id
      : null;
  }
}
export const sos = new Hono<{ Bindings: Env }>();
sos.get("/:action", async (c) => {
  const e = c.env;
  const sid =
    e.SOS_ORIGIN &&
    e.BETTER_AUTH_SECRET &&
    e.BETTER_AUTH_URL &&
    (await auth(e).api.getSession({ headers: c.req.raw.headers }))?.session.id;
  const allowed = sid && (await check(e, sid));
  if (c.req.param("action") === "access")
    return c.json({
      url: allowed && e.SOS_LAUNCH === "on" ? e.SOS_ORIGIN : null,
    });
  if (!allowed || !sid) return c.redirect("/#games");
  const { state, challenge } = c.req.query();
  if (
    c.req.param("action") !== "login" ||
    !/^[a-f0-9-]{36}$/.test(state || "") ||
    !/^[a-f0-9]{64}$/.test(challenge || "")
  )
    return c.text("Invalid request", 400);
  const code = crypto.randomUUID();
  await e.DB.batch([
    e.DB.prepare("DELETE FROM sos_handoffs WHERE expires<=?").bind(Date.now()),
    e.DB.prepare("INSERT INTO sos_handoffs VALUES(?,?,?,?)").bind(
      await digest(code),
      challenge,
      sid,
      Date.now() + 60000,
    ),
  ]);
  return c.redirect(
    e.SOS_ORIGIN + "/callback?state=" + state + "&code=" + code,
  );
});

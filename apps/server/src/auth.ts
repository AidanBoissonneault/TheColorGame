import { basePalette } from "@byaidan/sdk/visuals";
import { friendRoutes } from "./friends";
import { googleCallback, hub, legacy } from "./domains";
import { betterAuth } from "better-auth";
import { Hono } from "hono";
import { z } from "zod";
import { playerNameSchema, termsVersion } from "@byaidan/sdk/contracts";
import { assertSameOrigin, nameSchema, readJson } from "./lib/input";
import { HttpError } from "./lib/errors";

declare global {
  interface Env {
    BETTER_AUTH_SECRET?: string;
    BETTER_AUTH_URL?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    RESEND_API_KEY?: string;
    EMAIL_FROM?: string;
    SOS_OWNER_EMAIL?: string;
  }
}

function options(env: Env) {
  return {
    email: !!(env.RESEND_API_KEY && env.EMAIL_FROM),
    google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  };
}

async function send(env: Env, to: string, subject: string, url: string) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      subject,
      text:
        subject +
        " for Games ByAidan. Follow this link to continue:\n" +
        url +
        "\nIf you didn't request this, ignore this email.",
    }),
  });
  if (!response.ok) throw new Error("Account email delivery failed.");
}

export function auth(env: Env) {
  const enabled = options(env);
  return betterAuth({
    appName: "Games ByAidan",
    baseURL: env.BETTER_AUTH_URL!,
    secret: env.BETTER_AUTH_SECRET!,
    database: env.DB,
    rateLimit: { enabled: true, storage: "database" },
    socialProviders: {
      ...(enabled.google && {
        google: {
          clientId: env.GOOGLE_CLIENT_ID!,
          clientSecret: env.GOOGLE_CLIENT_SECRET!,
          ...(env.BETTER_AUTH_URL === hub && { redirectURI: legacy + googleCallback }),
        },
      }),
    },
    emailAndPassword: {
      enabled: enabled.email,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) =>
        send(env, user.email, "Reset your password", url),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) =>
        send(env, user.email, "Verify your email", url),
    },
  });
}

async function identity(env: Env, request: Request) {
  if (
    !env.BETTER_AUTH_SECRET ||
    !env.BETTER_AUTH_URL ||
    !request.headers.has("cookie")
  )
    return null;
  return (
    (await auth(env).api.getSession({ headers: request.headers }))?.user.id ??
    null
  );
}

function profile(env: Env, id: string) {
  return env.DB.prepare("SELECT name,username,icon FROM profiles LEFT JOIN profile_icons ON user_id=userId WHERE userId=?")
    .bind(id)
    .first<{ name: string; username: string; icon: string | null }>();
}

export async function playerIdentity(env: Env, request: Request) {
  const id = await identity(env, request);
  if (!id) {
    const guest = nameSchema.safeParse(await readJson(request));
    if (!guest.success)
      throw new HttpError(
        400,
        "INVALID_NAME",
        "Enter a name between 1 and 24 characters.",
      );
    return guest.data;
  }
  const player = await profile(env, id);
  if (!player)
    throw new HttpError(
      403,
      "PROFILE_REQUIRED",
      "Finish setting up your profile first.",
    );
  return { ...player, userId: id };
}

export const accounts = new Hono<{ Bindings: Env }>();
accounts.post("/presence", async c => {
  assertSameOrigin(c.req.raw);
  const id = await identity(c.env, c.req.raw);
  if (!id) return c.body(null, 401);
  const code = z.string().regex(/^[A-Z]{3}$/).safeParse(c.req.query("room"));
  await c.env.DB.prepare(`
    INSERT INTO presence(user_id,last_seen,room_code,room_seen)
    SELECT userId, ?2, ?3, CASE WHEN ?3 IS NOT NULL THEN ?2 END FROM profiles WHERE userId=?1
    ON CONFLICT(user_id) DO UPDATE SET last_seen=excluded.last_seen,
      room_code=coalesce(excluded.room_code,room_code),
      room_seen=coalesce(excluded.room_seen,room_seen)
  `).bind(id, Date.now(), code.data ?? null).run();
  return c.body(null, 204);
});

accounts.route("/friends", friendRoutes(identity));
accounts.post("/profile/icon", async c => {
  assertSameOrigin(c.req.raw);
  const id = await identity(c.env, c.req.raw);
  if (!id) return c.json({ message: "Sign in first." }, 401);
  const parsed = z.object({ icon: z.string() }).safeParse(await readJson(c.req.raw));
  if (!parsed.success || !basePalette.some(token => token.id === parsed.data.icon))
    return c.json({ message: "Choose an available icon." }, 400);
  const result = await c.env.DB.prepare(
    `INSERT INTO profile_icons(user_id, icon)
     SELECT userId, ? FROM profiles WHERE userId=?
     ON CONFLICT(user_id) DO UPDATE SET icon=excluded.icon`,
  ).bind(parsed.data.icon, id).run();
  if (!result.meta.changes) return c.json({ message: "Finish your profile first." }, 403);
  return c.json({ icon: parsed.data.icon });
});
accounts.get("/profile/stats", async (c) => {
  c.header("Cache-Control", "private, no-store");
  const id = await identity(c.env, c.req.raw);
  if (!id) return c.json({ message: "Sign in to see your stats." }, 401);
  const game = c.req.query("game");
  const stats = await c.env.DB.prepare(
    "SELECT game_id AS game, played, wins FROM game_stats WHERE user_id = ? AND (? IS NULL OR game_id = ?)",
  ).bind(id, game ?? null, game ?? null).all();
  return c.json(stats.results);
});
accounts.get("/profile", async (c) => {
  let id: string | undefined;
  if (
    c.env.BETTER_AUTH_SECRET &&
    c.env.BETTER_AUTH_URL &&
    c.req.header("cookie")
  ) {
    const session = await auth(c.env).api.getSession({
      headers: c.req.raw.headers,
      returnHeaders: true,
    });
    for (const cookie of session.headers.getSetCookie())
      c.header("set-cookie", cookie, { append: true });
    id = session.response?.user.id;
  }
  return c.json({
    methods:
      c.env.BETTER_AUTH_SECRET && c.env.BETTER_AUTH_URL ? options(c.env) : null,
    signedIn: !!id,
    player: id ? await profile(c.env, id) : null,
  });
});
accounts.post("/profile", async (c) => {
  assertSameOrigin(c.req.raw);
  const id = await identity(c.env, c.req.raw);
  if (!id) return c.json({ message: "Sign in again." }, 401);
  const parsed = z
    .object({
      name: playerNameSchema,
      username: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9_]{3,20}$/),
      accepted: z.literal(true),
    })
    .safeParse(await readJson(c.req.raw));
  if (!parsed.success)
    return c.json(
      { message: "Check your name, username and acceptance of the terms." },
      400,
    );
  const { name, username } = parsed.data;
  const reserved = c.env.SOS_OWNER_EMAIL?.trim().toLowerCase();
  if (reserved) {
    const owner = await c.env.DB.prepare(
      "SELECT id FROM user WHERE id=? AND lower(email)=? AND emailVerified=1",
    ).bind(id, reserved).first();
    if ((username === "aidan") !== !!owner)
      return c.json({ message: owner ? "Use your reserved username aidan." : "Username reserved." }, 409);
  }
  const result = await c.env.DB.prepare(
    "INSERT INTO profiles(userId,name,username,termsVersion,acceptedAt) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",
  )
    .bind(id, name, username, termsVersion, Date.now())
    .run();
  if (!result.meta.changes)
    return c.json(
      { message: "Username already taken or profile already set." },
      409,
    );
  return c.json({ name, username });
});
accounts.on(["GET", "POST"], "/auth/*", async (c) => {
  if (!c.env.BETTER_AUTH_SECRET || !c.env.BETTER_AUTH_URL)
    return c.json({ message: "Accounts are unavailable." }, 503);
  if (
    ["/api/auth/sign-up/email", "/api/auth/sign-in/social"].includes(
      c.req.path,
    ) &&
    c.req.header("x-accept-terms") !== termsVersion
  )
    return c.json({ message: "Please accept the terms." }, 400);
  return auth(c.env).handler(c.req.raw);
});

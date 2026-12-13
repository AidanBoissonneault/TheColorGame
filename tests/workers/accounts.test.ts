import { env, exports } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { expect, it, vi } from "vitest";

it("verifies email through Resend, persists a profile and uses it for room identity", async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  let link = "";
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(url).toBe("https://api.resend.com/emails");
    link = JSON.parse(String(init.body)).text.split("\n")[1];
    return Response.json({ id: "test" });
  });
  let cookie = "";
  const post = (path: string, data: unknown) =>
    exports.default.fetch("https://game.test/api/" + path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://game.test",
        cookie,
        "x-accept-terms": "2026-12-12",
      },
      body: JSON.stringify(data),
    });
  try {
    const response = await post("auth/sign-in/social", {
      provider: "google",
      callbackURL: "https://game.test/",
      disableRedirect: true,
    });
    const result = await response.json<{ url: string }>();
    expect(response.status, JSON.stringify(result)).toBe(200);
    const url = new URL(result.url);
    expect(url.hostname).toBe("accounts.google.com");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://game.test/api/auth/callback/google",
    );
    const signup = await post("auth/sign-up/email", {
      email: "ada@example.com",
      password: "correct horse test 124",
      name: "Player",
    });
    expect(signup.status, await signup.text()).toBe(200);
    expect(link).toContain("verify-email");
    const verify = await exports.default.fetch(link, { redirect: "manual" });
    cookie = verify.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(cookie).toContain("session_token");
    const player = { name: "Ada", username: "ada_1" };
    expect((await post("profile", player)).status).toBe(400);
    expect((await post("profile", { ...player, accepted: true })).status).toBe(
      200,
    );
    const room = await post("rooms", { name: "Wrong" });
    expect(await room.json()).toMatchObject({ room: { players: [player] } });
    expect((await post("auth/sign-out", {})).status).toBe(200);
    expect((await post("rooms", player)).status).toBe(400);
    const login = await post("auth/sign-in/email", {
      email: "ada@example.com",
      password: "correct horse test 124",
    });
    expect(login.status).toBe(200);
    cookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
    const restored = await exports.default.fetch(
      "https://game.test/api/profile",
      { headers: { cookie } },
    );
    expect(await restored.json()).toMatchObject({ signedIn: true, player });
  } finally {
    vi.unstubAllGlobals();
  }
}, 20000);

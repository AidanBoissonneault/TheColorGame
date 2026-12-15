import type { RoomState } from "../../apps/the-color-game/src/room";
import { colorProjections } from "../../apps/server/src/games/color-projections";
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
        "x-accept-terms": "2026-12-13",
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
    expect((await post("profile/icon", { icon: "T17" })).status).toBe(400);
    expect((await post("profile/icon", { icon: "C" })).status).toBe(200);
    const room = await post("rooms", { name: "Wrong" });
    expect(await room.json()).toMatchObject({ room: { players: [player] } });
    const other = await post("v1/games/color/rooms", { name: "Wrong" });
    expect(other.status).toBe(201);
    const seat = await other.json<{ playerId: string; room: RoomState }>();
    expect(seat.room.players).toMatchObject([{ ...player, icon: "C" }]);
    expect(seat.room.players[0]).not.toHaveProperty("userId");
    const linked = await env.DB.prepare("SELECT username FROM players JOIN profiles ON players.user_id=profiles.userId WHERE players.id=?")
      .bind(seat.playerId).first();
    expect(linked).toEqual({ username: player.username });
    const adaCookie = cookie;
    cookie = "";
    const getFriends = async (path = "") => (await exports.default.fetch(
      "https://game.test/api/friends" + path, { headers: { cookie } },
    )).json();
    expect(await getFriends()).toMatchObject({ message: "Sign in first." });
    const signup2 = await post("auth/sign-up/email", {
      email: "ben@example.com", password: "correct horse test 456", name: "Player",
    });
    expect(signup2.status).toBe(200);
    const verify2 = await exports.default.fetch(link, { redirect: "manual" });
    cookie = verify2.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect((await post("profile", { name: "Ben", username: "ben_2", accepted: true })).status).toBe(200);
    const benCookie = cookie;
    expect(await getFriends("?q=ADA")).toEqual([{ ...player, icon: "C", status: "none" }]);
    const change = async (action: string, username = "ada_1") =>
      (await post("friends", { action, username })).status;
    expect(await change("request")).toBe(200);
    expect(await change("accept")).toBe(409);
    expect(await getFriends("/rooms/color")).toEqual([]);
    cookie = adaCookie;
    expect(await getFriends()).toEqual([{ name: "Ben", username: "ben_2", icon: null, status: "received" }]);
    expect((await post("presence?room=" + seat.room.code, {})).status).toBe(204);
    const invite = () => post("friends/invites", { username: "ben_2", code: seat.room.code });
    expect((await invite()).status).toBe(409);
    expect(await change("accept", "ben_2")).toBe(200);
    expect((await invite()).status).toBe(200);
    expect(await getFriends("/invites")).toEqual([]);
    cookie = benCookie;
    expect(await getFriends()).toMatchObject([{ username: "ada_1", online: true, code: seat.room.code, stats: [] }]);
    expect(await getFriends("/rooms/color")).toContainEqual({
      username: "ada_1", code: seat.room.code, status: "In lobby",
    });
    expect(await getFriends("/invites")).toMatchObject([{ username: "ada_1", code: seat.room.code }]);
    expect(await change("remove")).toBe(200);
    expect(await getFriends("/invites")).toEqual([]);
    expect(await getFriends("/rooms/color")).toEqual([]);
    cookie = adaCookie;
    const playing: RoomState = { ...seat.room, phase: "playing", order: [seat.playerId] };
    const finished: RoomState = { ...playing, phase: "finished", winnerId: seat.playerId };
    await env.DB.batch(colorProjections(env.DB, finished, playing));
    await env.DB.batch(colorProjections(env.DB, finished, finished));
    const statsUrl = "https://game.test/api/profile/stats";
    expect((await exports.default.fetch(statsUrl)).status).toBe(401);
    const stats = await exports.default.fetch(statsUrl + "?game=color", { headers: { cookie } });
    expect(await stats.json()).toEqual([{ game: "color", played: 1, wins: 1 }]);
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
    expect(await restored.json()).toMatchObject({ signedIn: true, player: { ...player, icon: "C" } });
  } finally {
    vi.unstubAllGlobals();
  }
}, 40000);

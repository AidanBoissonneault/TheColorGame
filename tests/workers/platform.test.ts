import { env, exports } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { expect, it } from "vitest";
import type { RoomState } from "@color-link/shared";

const games = "/v1/games/";
const base = games + "color/rooms";
const request = (path: string, body?: object, token?: string) =>
  exports.default.fetch("https://game.test/api" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });

it("rejects unregistered game routes and credentials from a different room", async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  const created = await request(base, { name: "Host" });
  expect(created.status).toBe(201);
  const host = await created.json<{ room: RoomState; token: string }>();
  const { code } = host.room;
  const path = base + "/" + code;
  expect(await (await request("/v1/resolve/" + code)).json()).toEqual({
    game: "color",
    code,
  });
  expect(
    (await request(games + "unknown/rooms", { name: "guest" })).status,
  ).toBe(404);
  for (const other of [games + "stock/rooms/"]) {
    expect((await request(other + code, undefined, host.token)).status).toBe(
      404,
    );
    expect(
      (await request(other + code + "/join", { name: "guest" })).status,
    ).toBe(404);
    expect(
      (await request(other + code + "/commands", {}, host.token)).status,
    ).toBe(404);
  }
  const color = await (
    await request("/rooms", { name: "host" })
  ).json<{ room: { code: string }; token: string }>();
  expect((await request(path, undefined, color.token)).status).toBe(401);
  const ticket = await (
    await request(path + "/ticket", {}, host.token)
  ).json<{ ticket: string }>();
  const ws = await exports.default.fetch(
    "https://game.test/api/rooms/" +
      color.room.code +
      "/ws?ticket=" +
      ticket.ticket,
    { headers: { upgrade: "websocket", origin: "https://game.test" } },
  );
  expect(ws.status).toBe(401);
});

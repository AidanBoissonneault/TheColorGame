import type { Table } from "../../apps/the-memory-holdem-game/src/game/engine";
import { env, exports } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { expect, it } from "vitest";
import type { RoomState } from "../../apps/the-color-game/src/room";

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

it("keeps poker grids private across snapshots, spectators and event history", async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  const endpoint = games + "poker/rooms";
  const host = await (
    await request(endpoint, { name: "Host" })
  ).json<{ room: Table; token: string }>();
  const path = endpoint + "/" + host.room.code;
  const guest = await (
    await request(path + "/join", { name: "Guest" })
  ).json<{ room: Table; token: string }>();
  const start = await request(
    path + "/commands",
    {
      commandId: crypto.randomUUID(),
      expectedRevision: guest.room.revision,
      action: { type: "start", chips: 1000, blind: 20, memory: 15, turn: 30 },
    },
    host.token,
  );
  expect(start.status).toBe(200);
  const state = await start.json<{ room: Table }>();
  expect(state.room.seats.map((s) => s.grid.length)).toEqual([16, 0]);
  const other = await (
    await request(path, undefined, guest.token)
  ).json<{ room: Table }>();
  expect(other.room.seats.map((s) => s.grid.length)).toEqual([0, 16]);
  expect(other.room.board).toEqual([]);
  const viewer = await (
    await request(path + "/watch", {})
  ).json<{ room: Table }>();
  expect(viewer.room.seats.flatMap((s) => s.grid)).toEqual([]);
  const history = await (
    await request(path + "/events", undefined, host.token)
  ).json<{ events: { room: Table }[] }>();
  expect(history.events.at(-1)?.room.seats.map((s) => s.grid.length)).toEqual([
    0, 0,
  ]);
  expect(
    (await request(base + "/" + host.room.code, undefined, host.token)).status,
  ).toBe(404);
});

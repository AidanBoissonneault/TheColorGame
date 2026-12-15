import { env, exports } from "cloudflare:workers";
import {
  applyD1Migrations,
  evictDurableObject,
  runDurableObjectAlarm,
  type D1Migration,
} from "cloudflare:test";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createSquareArena, type Arena } from "@byaidan/sdk/board";
import { type GameAction, type RoomState } from "../../apps/the-color-game/src/room";

declare global {
  namespace Cloudflare {
    interface Env {
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}

interface Session {
  room: RoomState;
  playerId: string;
  token: string;
}
const request = (
  path: string,
  method = "GET",
  body?: unknown,
  token?: string,
) =>
  exports.default.fetch(`https://game.test/api${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
async function create(name = "Host"): Promise<Session> {
  const response = await request("/rooms", "POST", { name });
  expect(response.status).toBe(201);
  return response.json();
}
async function join(host: Session, name = "Guest"): Promise<Session> {
  const response = await request(`/rooms/${host.room.code}/join`, "POST", {
    name,
  });
  expect(response.status).toBe(201);
  return response.json();
}
async function snapshot(session: Session): Promise<RoomState> {
  const response = await request(
    `/rooms/${session.room.code}`,
    "GET",
    undefined,
    session.token,
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as { room: RoomState }).room;
}
async function command(
  session: Session,
  action: GameAction,
): Promise<RoomState> {
  const state = await snapshot(session);
  const response = await request(
    `/rooms/${state.code}/commands`,
    "POST",
    {
      commandId: crypto.randomUUID(),
      expectedRevision: state.revision,
      action,
    },
    session.token,
  );
  expect(response.status, JSON.stringify(await response.clone().json())).toBe(
    200,
  );
  return ((await response.json()) as { room: RoomState }).room;
}
async function playing(arena: Arena | null = null) {
  const host = await create();
  const guest = await join(host);
  await command(host, { type: "ready", ready: true });
  await command(guest, { type: "ready", ready: true });
  await command(host, { type: "start" });
  await command(host, { type: "submit_arena", arena });
  const selected = await command(guest, { type: "submit_arena", arena: null });
  const chooser = selected.chooserId === host.playerId ? host : guest;
  const state = await command(chooser, {
    type: "choose_order",
    firstPlayerId: host.playerId,
  });
  return { host, guest, state };
}

it("enforces room-wide idle expiry, including after a rematch", async () => {
  const lobby = await create();
  expect(lobby.room.code).toMatch(/^[A-Z]{3}$/);
  expect(lobby.room.idleUntil! - Date.now()).toBeGreaterThan(19 * 60_000);
  expect((await snapshot(lobby)).idleUntil).toBe(lobby.room.idleUntil);
  const {host, state} = await playing();
  expect(state.idleUntil! - Date.now()).toBeLessThanOrEqual(600_000);
  await command(host, {type:"forfeit"});
  const again = await command(host, {type:"play_again"});
  expect(again.idleUntil! - Date.now()).toBeLessThanOrEqual(600_000);
  expect(again.idleUntil! - Date.now()).toBeGreaterThan(590_000);
  await env.DB.prepare("UPDATE rooms SET expires_at=? WHERE id=?").bind(Date.now(),state.id).run();
  expect((await request("/rooms/"+state.code,"GET",undefined,host.token)).status).toBe(404);
});

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
beforeEach(async () => {
  await env.DB.prepare("DELETE FROM rate_limits").run();
});

describe("Worker, room coordinator and D1", () => {
  it("persists extended token IDs in placements and proof paths", async () => {
    const { host, guest } = await playing(createSquareArena(6));
    await command(host, { type: "place", pieces: [{ x: 0, y: 0, color: "T17" }] });
    await command(guest, { type: "challenge" });
    const proof = {
      partners: [{ x: 5, y: 0, color: "T17" }],
      paths: [{ color: "T17", cells: Array.from({ length: 6 }, (_, x) => ({ x, y: 0 })) }],
    };
    const saved = await command(host, { type: "save_proof", proof });
    expect((await snapshot(host)).proof).toEqual(proof);
    expect(await env.DB.prepare("SELECT color FROM round_pieces WHERE round_id=?").bind(saved.id).first("color")).toBe("T17");
    expect(await env.DB.prepare("SELECT color FROM proof_paths WHERE room_id=? AND revision=?").bind(saved.id, saved.revision).first("color")).toBe("T17");
    expect((await command(host, { type: "submit_proof", proof })).phase).toBe("finished");
  });

  it("persists a rematch and retains the players who remain", async () => {
    const { host, guest } = await playing(createSquareArena(6));
    const finished = await command(host, { type: "forfeit" });
    expect(finished.phase).toBe("finished");
    const lobby = await command(host, { type: "play_again" });
    expect(lobby.phase).toBe("lobby");
    expect(lobby.players).toHaveLength(2);
    expect(lobby.players.every((player) => !player.eliminated)).toBe(true);
    expect(await snapshot(guest)).toEqual(lobby);
    const left = await command(guest, { type: "leave_room" });
    expect(left.players.map((player) => player.id)).toEqual([host.playerId]);
    expect(await snapshot(host)).toEqual(left);
  });

  it("admits a read-only shared screen to full or running rooms without taking a seat", async () => {
    const host = await create();
    for (let index = 1; index < 8; index++)
      await join(host, `Player ${index + 1}`);
    const before = await snapshot(host);
    const response = await request(`/rooms/${before.code}/watch`, "POST", {});
    expect(response.status).toBe(201);
    const viewer = (await response.json()) as Session & { viewer: boolean };
    expect(viewer.viewer).toBe(true);
    expect(viewer.room).toEqual(before);
    expect(viewer.room.players).toHaveLength(8);
    expect(await snapshot(viewer)).toEqual(before);
    const forbidden = await request(
      `/rooms/${before.code}/commands`,
      "POST",
      {
        commandId: crypto.randomUUID(),
        expectedRevision: before.revision,
        action: { type: "forfeit" },
      },
      viewer.token,
    );
    expect(forbidden.status).toBe(403);
    const otherRoom = await create("Another host");
    expect(
      (
        await request(
          `/rooms/${otherRoom.room.code}`,
          "GET",
          undefined,
          viewer.token,
        )
      ).status,
    ).toBe(401);
    const ticketResponse = await request(
      `/rooms/${before.code}/ticket`,
      "POST",
      {},
      viewer.token,
    );
    const { ticket } = (await ticketResponse.json()) as { ticket: string };
    const opened = await exports.default.fetch(
      `https://game.test/api/rooms/${before.code}/ws?ticket=${ticket}`,
      {
        headers: { upgrade: "websocket", origin: "https://game.test" },
      },
    );
    expect(opened.status).toBe(101);
    const socket = opened.webSocket!;
    socket.accept();
    try {
      const broadcast = new Promise<RoomState>((resolve) =>
        socket.addEventListener("message", (event) => {
          const frame = JSON.parse(String(event.data));
          if (frame.type === "state" && frame.room.revision > before.revision)
            resolve(frame.room);
        }),
      );
      const started = await command(host, { type: "start" });
      expect(await broadcast).toEqual(started);
      expect(started.players).toHaveLength(8);
      expect(
        (await request(`/rooms/${before.code}/watch`, "POST", {})).status,
      ).toBe(201);
    } finally {
      socket.close(1000);
    }
  });

  it("shares only valid active-turn previews without committing or advancing the room", async () => {
    const { host, guest, state } = await playing(createSquareArena(6));
    async function connect(session: Session) {
      const ticketResponse = await request(
        `/rooms/${host.room.code}/ticket`,
        "POST",
        {},
        session.token,
      );
      const { ticket } = (await ticketResponse.json()) as { ticket: string };
      const response = await exports.default.fetch(
        `https://game.test/api/rooms/${host.room.code}/ws?ticket=${ticket}`,
        {
          headers: { upgrade: "websocket", origin: "https://game.test" },
        },
      );
      const socket = response.webSocket!;
      socket.accept();
      return socket;
    }
    const sender = await connect(host);
    const observer = await connect(guest);
    try {
      const received = new Promise<unknown>((resolve) => {
        observer.addEventListener("message", (event) => {
          const frame = JSON.parse(String(event.data));
          if (frame.type === "preview") resolve(frame);
        });
      });
      sender.send(
        JSON.stringify({
          type: "preview",
          revision: state.revision - 1,
          pieces: [{ x: 0, y: 0, color: "A" }],
        }),
      );
      sender.send(
        JSON.stringify({
          type: "preview",
          revision: state.revision,
          pieces: [{ x: 8, y: 8, color: "A" }],
        }),
      );
      sender.send(
        JSON.stringify({
          type: "preview",
          revision: state.revision,
          pieces: [
            { x: 0, y: 0, color: "A" },
            { x: 1, y: 0, color: "B" },
          ],
        }),
      );
      sender.send(
        JSON.stringify({
          type: "preview",
          revision: state.revision,
          pieces: [{ x: 2, y: 1, color: "B" }],
        }),
      );
      expect(await received).toEqual({
        type: "preview",
        revision: state.revision,
        actorId: host.playerId,
        pieces: [{ x: 2, y: 1, color: "B" }],
      });
      expect(await snapshot(host)).toEqual(state);
    } finally {
      sender.close(1000);
      observer.close(1000);
    }
  });

  it("limits a player's WebSocket messages across connections and resumes after the window", async () => {
    const { host, guest, state } = await playing(createSquareArena(6));
    async function connect(session: Session) {
      const ticketResponse = await request(`/rooms/${host.room.code}/ticket`, "POST", {}, session.token);
      const { ticket } = await ticketResponse.json() as { ticket: string };
      const response = await exports.default.fetch(`https://game.test/api/rooms/${host.room.code}/ws?ticket=${ticket}`, {
        headers: { upgrade: "websocket", origin: "https://game.test" },
      });
      const socket = response.webSocket!;
      socket.accept();
      return socket;
    }
    const first = await connect(host);
    const second = await connect(host);
    const observer = await connect(guest);
    let previews = 0;
    observer.addEventListener("message", event => {
      if (JSON.parse(String(event.data)).type === "preview") previews++;
    });
    try {
      const frame = JSON.stringify({ type: "preview", revision: state.revision, pieces: [{ x: 0, y: 0, color: "A" }] });
      for (let i = 0; i < 60; i++) (i % 2 ? first : second).send(frame);
      await new Promise(resolve => setTimeout(resolve, 500));
      expect(previews).toBeGreaterThan(0);
      expect(previews).toBeLessThanOrEqual(30);
      const before = previews;
      await new Promise(resolve => setTimeout(resolve, 1100));
      first.send(frame);
      await vi.waitFor(() => expect(previews).toBeGreaterThan(before));
      expect(await snapshot(host)).toEqual(state);
    } finally {
      first.close(1000);
      second.close(1000);
      observer.close(1000);
    }
  });

  it("validates names and requires authentication", async () => {
    expect((await request("/rooms", "POST", { name: " " })).status).toBe(400);
    const host = await create();
    expect((await request(`/rooms/${host.room.code}`)).status).toBe(401);
    expect(
      (await request(`/rooms/${host.room.code}`, "GET", undefined, "wrong"))
        .status,
    ).toBe(401);
  });

  it("isolates rooms and rejects non-host starts", async () => {
    const host = await create();
    const guest = await join(host);
    const unrelated = await create("Other room");
    expect(
      (
        await request(
          `/rooms/${host.room.code}`,
          "GET",
          undefined,
          unrelated.token,
        )
      ).status,
    ).toBe(401);
    const response = await request(
      `/rooms/${host.room.code}/commands`,
      "POST",
      {
        commandId: crypto.randomUUID(),
        expectedRevision: (await snapshot(host)).revision,
        action: { type: "start" },
      },
      guest.token,
    );
    expect(response.status).toBe(400);
    expect((await snapshot(host)).phase).toBe("lobby");
  });

  it("generates all-skip square arenas and persists selection across eviction", async () => {
    const { host, state } = await playing();
    expect(state.arena!.width).toBeGreaterThanOrEqual(4);
    expect(state.arena!.width).toBeLessThanOrEqual(16);
    expect(state.arena!.height).toBe(state.arena!.width);
    await evictDurableObject(env.ROOMS.getByName(state.id));
    expect(await snapshot(host)).toEqual(state);
    const cells = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM round_cells WHERE round_id=?",
    )
      .bind(state.id)
      .first<{ count: number }>();
    expect(cells!.count).toBe(state.arena!.cells.length);
  });

  it("preserves a custom arena and validates off-map placements server-side", async () => {
    const arena = createSquareArena(9, "A corner missing");
    arena.cells = arena.cells.filter((cell) => cell.x !== 8 || cell.y !== 8);
    const { host, guest, state } = await playing(arena);
    expect(state.arena).toEqual(arena);
    expect(state.chooserId).toBe(guest.playerId);
    const response = await request(
      `/rooms/${state.code}/commands`,
      "POST",
      {
        commandId: crypto.randomUUID(),
        expectedRevision: state.revision,
        action: { type: "place", pieces: [{ x: 8, y: 8, color: "A" }] },
      },
      host.token,
    );
    expect(response.status).toBe(400);
    expect((await snapshot(host)).revision).toBe(state.revision);
    expect((await snapshot(host)).pieces).toEqual([]);
  });

  it("rejects oversized and preset-piece arenas through the server command path", async () => {
    const host = await create();
    const guest = await join(host);
    await command(host, { type: "ready", ready: true });
    await command(guest, { type: "ready", ready: true });
    await command(host, { type: "start" });
    const state = await snapshot(host);
    const submit = (arena: Arena) =>
      request(
        `/rooms/${state.code}/commands`,
        "POST",
        {
          commandId: crypto.randomUUID(),
          expectedRevision: state.revision,
          action: { type: "submit_arena", arena },
        },
        host.token,
      );
    expect((await submit(createSquareArena(17))).status).toBe(400);
    const withPieces = createSquareArena(9);
    withPieces.pieces = [{ x: 0, y: 0, color: "A" }];
    expect((await submit(withPieces)).status).toBe(400);
    const valid = await submit(createSquareArena(9));
    expect(valid.status).toBe(200);
    expect((await snapshot(host)).submissions[host.playerId]?.pieces).toEqual(
      [],
    );
  });

  it("deduplicates retries, rejects changed payloads and rolls back stale turns", async () => {
    const { host, state } = await playing(createSquareArena(9));
    const body = {
      commandId: crypto.randomUUID(),
      expectedRevision: state.revision,
      action: { type: "place", pieces: [{ x: 0, y: 0, color: "A" }] },
    };
    const send = (payload: unknown) =>
      request(`/rooms/${state.code}/commands`, "POST", payload, host.token);
    expect((await send(body)).status).toBe(200);
    expect((await send(body)).status).toBe(200);
    expect((await send({ ...body, action: { type: "forfeit" } })).status).toBe(
      409,
    );
    expect(
      (await send({ ...body, commandId: crypto.randomUUID() })).status,
    ).toBe(409);
    const current = await snapshot(host);
    expect(current.revision).toBe(state.revision + 1);
    expect(current.pieces).toHaveLength(1);
    const pieces = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM round_pieces WHERE round_id=?",
    )
      .bind(state.id)
      .first<{ count: number }>();
    expect(pieces!.count).toBe(1);
  });

  it("serializes concurrent actions against the same revision", async () => {
    const { host, state } = await playing(createSquareArena(9));
    const results = await Promise.all(
      [0, 1].map((x) =>
        request(
          `/rooms/${state.code}/commands`,
          "POST",
          {
            commandId: crypto.randomUUID(),
            expectedRevision: state.revision,
            action: { type: "place", pieces: [{ x, y: 0, color: "A" }] },
          },
          host.token,
        ),
      ),
    );
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect((await snapshot(host)).pieces).toHaveLength(1);
  });

  it("accepts proof and persists elimination, proof paths and winner", async () => {
    const { host, guest } = await playing(createSquareArena(9));
    await command(host, {
      type: "place",
      pieces: [{ x: 0, y: 0, color: "A" }],
    });
    await command(guest, { type: "challenge" });
    const state = await command(host, {
      type: "submit_proof",
      proof: {
        partners: [{ x: 5, y: 0, color: "A" }],
        paths: [
          {
            color: "A",
            cells: Array.from({ length: 6 }, (_, x) => ({ x, y: 0 })),
          },
        ],
      },
    });
    expect(state.phase).toBe("finished");
    expect(state.winnerId).toBe(host.playerId);
    const round = await env.DB.prepare(
      "SELECT winner_id FROM rounds WHERE id=?",
    )
      .bind(state.id)
      .first<{ winner_id: string }>();
    expect(round!.winner_id).toBe(host.playerId);
    const events = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM round_events WHERE room_id=?",
    )
      .bind(state.id)
      .first<{ count: number }>();
    expect(events!.count).toBeGreaterThan(5);
  });

  it("disconnects an open player socket when its room expires", async () => {
    const host = await create();
    const path = "/rooms/" + host.room.code;
    const response = await request(path + "/ticket", "POST", {}, host.token);
    const { ticket } = await response.json<{ ticket: string }>();
    const opened = await exports.default.fetch(
      "https://game.test/api" + path + "/ws?ticket=" + ticket,
      { headers: { upgrade: "websocket", origin: "https://game.test" } },
    );
    const socket = opened.webSocket!;
    socket.accept();
    const closed = new Promise<number>(resolve => {
      socket.addEventListener("close", event => resolve(event.code));
    });
    await env.DB.prepare("UPDATE rooms SET expires_at=? WHERE id=?")
      .bind(Date.now(), host.room.id).run();
    await runDurableObjectAlarm(env.ROOMS.getByName(host.room.id));
    expect(await closed).toBe(4001);
    socket.close();
  });

  it("uses single-use WebSocket tickets", async () => {
    const host = await create();
    const ticketResponse = await request(
      `/rooms/${host.room.code}/ticket`,
      "POST",
      {},
      host.token,
    );
    const { ticket } = (await ticketResponse.json()) as { ticket: string };
    const open = () =>
      exports.default.fetch(
        `https://game.test/api/rooms/${host.room.code}/ws?ticket=${ticket}`,
        { headers: { upgrade: "websocket", origin: "https://game.test" } },
      );
    const first = await open();
    expect(first.status).toBe(101);
    const socket = first.webSocket!;
    socket.accept();
    expect((await open()).status).toBe(401);
    socket.close(1000);
  });

  it("persists host migration, broadcasts lobby withdrawal, and leaves seats available for replacements", async () => {
    const host = await create("Departing host");
    const guest = await join(host, "Remaining player");
    const ticketResponse = await request(
      `/rooms/${host.room.code}/ticket`,
      "POST",
      {},
      host.token,
    );
    const { ticket } = (await ticketResponse.json()) as { ticket: string };
    const opened = await exports.default.fetch(
      `https://game.test/api/rooms/${host.room.code}/ws?ticket=${ticket}`,
      {
        headers: { upgrade: "websocket", origin: "https://game.test" },
      },
    );
    expect(opened.status).toBe(101);
    const socket = opened.webSocket!;
    socket.accept();

    const before = await snapshot(host);
    const commandId = crypto.randomUUID();
    const body = {
      commandId,
      expectedRevision: before.revision,
      action: { type: "forfeit" },
    };
    const broadcast = new Promise<RoomState>((resolve) => {
      socket.addEventListener("message", (event) => {
        const message = JSON.parse(String(event.data)) as {
          type: string;
          room: RoomState;
        };
        if (
          message.type === "state" &&
          message.room.revision === before.revision + 1
        )
          resolve(message.room);
      });
    });
    const response = await request(
      `/rooms/${before.code}/commands`,
      "POST",
      body,
      host.token,
    );
    expect(response.status).toBe(200);
    const withdrawn = ((await response.json()) as { room: RoomState }).room;
    expect(await broadcast).toEqual(withdrawn);
    expect(withdrawn.phase).toBe("lobby");
    expect(withdrawn.hostId).toBe(guest.playerId);
    expect(withdrawn.winnerId).toBeNull();
    expect(
      await env.DB.prepare("SELECT host_id FROM rooms WHERE id=?")
        .bind(withdrawn.id)
        .first("host_id"),
    ).toBe(guest.playerId);
    expect(
      await env.DB.prepare(
        "SELECT COUNT(*) AS count FROM round_events WHERE room_id=? AND event_type='forfeit'",
      )
        .bind(withdrawn.id)
        .first("count"),
    ).toBe(1);
    expect(
      await env.DB.prepare(
        "SELECT COUNT(*) AS count FROM command_receipts WHERE room_id=? AND command_id=?",
      )
        .bind(withdrawn.id, commandId)
        .first("count"),
    ).toBe(1);
    const retry = await request(
      `/rooms/${before.code}/commands`,
      "POST",
      body,
      host.token,
    );
    expect(((await retry.json()) as { room: RoomState }).room).toEqual(
      withdrawn,
    );

    const replacement = await join(host, "Replacement player");
    const joined = await snapshot(guest);
    expect(joined.players.map((player) => player.seat)).toEqual([0, 1, 2]);
    expect(new Set(joined.players.map((player) => player.seat)).size).toBe(3);
    expect(joined.hostId).toBe(guest.playerId);
    await command(guest, { type: "ready", ready: true });
    await command(replacement, { type: "ready", ready: true });
    expect((await command(guest, { type: "start" })).phase).toBe(
      "arena_submission",
    );
    socket.close(1000);
  });

  it("lets the first replacement host an empty lobby after everyone withdraws", async () => {
    const host = await create("Only original player");
    const empty = await command(host, { type: "forfeit" });
    expect(empty.phase).toBe("lobby");
    expect(empty.winnerId).toBeNull();
    expect(empty.players.every((player) => player.eliminated)).toBe(true);

    const replacement = await join(host, "Replacement host");
    const newGuest = await join(replacement, "New guest");
    const state = await snapshot(replacement);
    expect(state.hostId).toBe(replacement.playerId);
    expect(state.players.map((player) => player.seat)).toEqual([0, 1, 2]);
    expect(
      await env.DB.prepare("SELECT host_id FROM rooms WHERE id=?")
        .bind(state.id)
        .first("host_id"),
    ).toBe(replacement.playerId);
    await command(replacement, { type: "ready", ready: true });
    await command(newGuest, { type: "ready", ready: true });
    expect((await command(replacement, { type: "start" })).phase).toBe(
      "arena_submission",
    );
  });

  it("keeps an existing 32×32 arena playable and present in replay snapshots", async () => {
    const { host, guest, state } = await playing(createSquareArena(9));
    const arena = createSquareArena(32, "Legacy 32×32");
    const legacy = {
      ...state,
      arena,
      pieces: [
        { x: 0, y: 0, color: "A" },
        { x: 5, y: 0, color: "A" },
      ],
    };
    const legacyJson = JSON.stringify(legacy);
    await env.DB.batch([
      env.DB.prepare("UPDATE rooms SET state_json=? WHERE id=?").bind(
        legacyJson,
        state.id,
      ),
      env.DB.prepare("UPDATE rounds SET arena_json=? WHERE id=?").bind(
        JSON.stringify(arena),
        state.id,
      ),
      env.DB.prepare("DELETE FROM round_pieces WHERE round_id=?").bind(
        state.id,
      ),
      env.DB.prepare("DELETE FROM round_cells WHERE round_id=?").bind(state.id),
      env.DB.prepare(
        `INSERT INTO round_cells(round_id,x,y)
        SELECT ?,json_extract(value,'$.x'),json_extract(value,'$.y') FROM json_each(?,'$.arena.cells')`,
      ).bind(state.id, legacyJson),
      env.DB.prepare(
        `INSERT INTO round_pieces(round_id,x,y,color)
        SELECT ?,json_extract(value,'$.x'),json_extract(value,'$.y'),json_extract(value,'$.color') FROM json_each(?,'$.pieces')`,
      ).bind(state.id, legacyJson),
      env.DB.prepare(
        `UPDATE round_events SET state_json=? WHERE room_id=? AND revision=?`,
      ).bind(legacyJson, state.id, state.revision),
    ]);
    const restored = await snapshot(host);
    expect(restored.arena?.width).toBe(32);
    const placed = await command(host, {
      type: "place",
      pieces: [{ x: 0, y: 1, color: "B" }],
    });
    expect(placed.pieces).toHaveLength(3);
    await command(guest, { type: "challenge" });
    const finished = await command(host, {
      type: "submit_proof",
      proof: {
        partners: [{ x: 5, y: 1, color: "B" }],
        paths: ["A", "B"].map((color, y) => ({
          color,
          cells: Array.from({ length: 6 }, (_, x) => ({ x, y })),
        })),
      },
    });
    expect(finished.phase).toBe("finished");
    expect(finished.arena?.width).toBe(32);
    const replayResponse = await request(
      `/rooms/${state.code}/events?after=${state.revision - 1}&limit=10`,
      "GET",
      undefined,
      host.token,
    );
    const replay = (await replayResponse.json()) as {
      events: { room: RoomState }[];
    };
    expect(replay.events[0]?.room.arena?.width).toBe(32);
    expect(replay.events.at(-1)?.room.phase).toBe("finished");
  });

  it("supports a full eight-player lobby and persists elimination until one survivor", async () => {
    const host = await create("Player 1");
    const participants = [host];
    for (let index = 2; index <= 8; index++)
      participants.push(await join(host, `Player ${index}`));
    const overflow = await request(`/rooms/${host.room.code}/join`, "POST", {
      name: "Ninth player",
    });
    expect(overflow.status).toBe(409);
    for (const player of participants)
      await command(player, { type: "ready", ready: true });
    await command(host, { type: "start" });
    let state = await snapshot(host);
    for (const player of participants)
      state = await command(player, { type: "submit_arena", arena: null });
    const chooser = participants.find(
      (player) => player.playerId === state.chooserId,
    )!;
    state = await command(chooser, {
      type: "choose_order",
      firstPlayerId: host.playerId,
    });
    expect(state.order).toEqual(participants.map((player) => player.playerId));
    for (let eliminated = 0; eliminated < 7; eliminated++) {
      const current = participants.find(
        (player) => player.playerId === state.currentPlayerId,
      )!;
      state = await command(current, { type: "forfeit" });
      expect(state.players.filter((player) => player.eliminated)).toHaveLength(
        eliminated + 1,
      );
      expect(state.phase).toBe(eliminated === 6 ? "finished" : "recovery");
      expect(state.winnerId).toBe(
        eliminated === 6 ? participants[7]!.playerId : null,
      );
    }
    const saved = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM room_players WHERE room_id=? AND eliminated=1",
    )
      .bind(state.id)
      .first<{ count: number }>();
    expect(saved!.count).toBe(7);
    expect(await snapshot(participants[7]!)).toEqual(state);
  });
});


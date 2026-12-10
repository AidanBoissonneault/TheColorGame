import { Hono } from "hono";
import { roomCode, sessionToken, hash } from "../lib/crypto";
import {
  assertSameOrigin,
  codeSchema,
  nameSchema,
  readJson,
} from "../lib/input";
import { HttpError } from "../lib/errors";
import { findRoom } from "../repositories/rooms";
import {
  authenticate,
  authenticateSession,
  sessionStatement,
} from "../repositories/sessions";
import { checkLobbyRateLimit } from "../repositories/rate-limit";
import { issueTicket } from "../repositories/tickets";
import { readHistory } from "../repositories/history";

export const roomRoutes = new Hono<{ Bindings: Env }>();

roomRoutes.post("/", async (c) => {
  assertSameOrigin(c.req.raw);
  await checkLobbyRateLimit(c.env.DB, c.req.raw);
  const parsed = nameSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success)
    throw new HttpError(
      400,
      "INVALID_NAME",
      "Enter a name between 1 and 24 characters.",
    );
  // Room codes use the database's unique constraint as the final collision guard.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = roomCode();
    const exists = await c.env.DB.prepare("SELECT id FROM rooms WHERE code=?")
      .bind(code)
      .first();
    if (exists) continue;
    const id = crypto.randomUUID();
    const stub = c.env.ROOMS.getByName(id);
    const response = await stub.fetch(
      new Request("https://room.internal/initialize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, code, name: parsed.data.name }),
      }),
    );
    if (response.status < 500) return response;
    const collision = await c.env.DB.prepare(
      "SELECT id FROM rooms WHERE code=?",
    )
      .bind(code)
      .first();
    if (!collision) return response;
  }
  throw new HttpError(
    503,
    "CODE_UNAVAILABLE",
    "Could not allocate a room code. Please retry.",
  );
});

roomRoutes.use("/:code/*", async (c, next) => {
  assertSameOrigin(c.req.raw);
  await next();
});

roomRoutes.post("/:code/join", async (c) => {
  assertSameOrigin(c.req.raw);
  await checkLobbyRateLimit(c.env.DB, c.req.raw);
  const code = codeSchema.safeParse(c.req.param("code"));
  if (!code.success)
    throw new HttpError(
      404,
      "ROOM_NOT_FOUND",
      "Enter a valid six-character room code.",
    );
  const parsed = nameSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success)
    throw new HttpError(
      400,
      "INVALID_NAME",
      "Enter a name between 1 and 24 characters.",
    );
  const record = await findRoom(c.env.DB, code.data);
  return c.env.ROOMS.getByName(record.id).fetch(
    new Request("https://room.internal/join", {
      method: "POST",
      headers: { "content-type": "application/json", "x-room-id": record.id },
      body: JSON.stringify(parsed.data),
    }),
  );
});

roomRoutes.get("/:code", async (c) => {
  const record = await findRoom(c.env.DB, c.req.param("code").toUpperCase());
  const { playerId, viewer } = await authenticateSession(
    c.env.DB,
    c.req.raw,
    record.id,
  );
  return c.env.ROOMS.getByName(record.id).fetch(
    new Request("https://room.internal/snapshot", {
      headers: {
        "x-room-id": record.id,
        "x-player-id": playerId,
        "x-viewer": viewer ? "1" : "0",
      },
    }),
  );
});

roomRoutes.get("/:code/events", async (c) => {
  const record = await findRoom(c.env.DB, c.req.param("code").toUpperCase());
  await authenticateSession(c.env.DB, c.req.raw, record.id);
  return c.json(
    await readHistory(
      c.env.DB,
      record.id,
      c.req.query("after"),
      c.req.query("limit"),
    ),
  );
});

roomRoutes.post("/:code/commands", async (c) => {
  const record = await findRoom(c.env.DB, c.req.param("code").toUpperCase());
  const playerId = await authenticate(c.env.DB, c.req.raw, record.id);
  const input = await readJson(c.req.raw);
  return c.env.ROOMS.getByName(record.id).fetch(
    new Request("https://room.internal/command", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-room-id": record.id,
        "x-player-id": playerId,
      },
      body: JSON.stringify(input),
    }),
  );
});

roomRoutes.post("/:code/ticket", async (c) => {
  const record = await findRoom(c.env.DB, c.req.param("code").toUpperCase());
  const { playerId, viewer } = await authenticateSession(
    c.env.DB,
    c.req.raw,
    record.id,
  );
  return c.json({
    ticket: await issueTicket(c.env.DB, record.id, playerId, viewer),
  });
});

roomRoutes.post("/:code/watch", async (c) => {
  await checkLobbyRateLimit(c.env.DB, c.req.raw);
  const code = codeSchema.safeParse(c.req.param("code"));
  if (!code.success)
    throw new HttpError(
      404,
      "ROOM_NOT_FOUND",
      "Enter a valid six-character room code.",
    );
  const record = await findRoom(c.env.DB, code.data);
  const playerId = crypto.randomUUID();
  const token = sessionToken();
  const now = Date.now();
  // Viewers have a session identity, but never receive a seat or mutate room state.
  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO players(id,name,created_at) VALUES (?,?,?)",
    ).bind(playerId, "Viewer", now),
    sessionStatement(
      c.env.DB,
      record.id,
      playerId,
      await hash(token),
      now,
      true,
    ),
  ]);
  const response = await c.env.ROOMS.getByName(record.id).fetch(
    new Request("https://room.internal/snapshot", {
      headers: {
        "x-room-id": record.id,
        "x-player-id": playerId,
        "x-viewer": "1",
      },
    }),
  );
  if (!response.ok) return response;
  const { room } = (await response.json()) as {
    room: import("@color-link/shared").RoomState;
  };
  return c.json({ room, playerId, token, viewer: true }, 201);
});

roomRoutes.get("/:code/ws", async (c) => {
  if (c.req.header("upgrade")?.toLowerCase() !== "websocket")
    throw new HttpError(
      426,
      "UPGRADE_REQUIRED",
      "A WebSocket connection is required.",
    );
  const record = await findRoom(c.env.DB, c.req.param("code").toUpperCase());
  const url = new URL("https://room.internal/socket");
  url.searchParams.set("ticket", c.req.query("ticket") ?? "");
  return c.env.ROOMS.getByName(record.id).fetch(
    new Request(url, {
      headers: { upgrade: "websocket", "x-room-id": record.id },
    }),
  );
});

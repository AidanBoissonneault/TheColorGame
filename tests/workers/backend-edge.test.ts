import type { Proof } from "../../apps/the-color-game/src/proof";
import { env, exports } from "cloudflare:workers";
import {
  applyD1Migrations,
  evictDurableObject,
  runDurableObjectAlarm,
} from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { applyCommand, type GameAction, type RoomState } from "../../apps/the-color-game/src/room";
import { createSquareArena } from "@byaidan/sdk/board";
import { commitMutation } from "../../apps/server/src/repositories/events";
import { cleanExpiredData } from "../../apps/server/src/services/retention";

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
  exports.default.fetch(`https://edge.test/api${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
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
async function playing() {
  const hostResponse = await request("/rooms", "POST", { name: "Edge host" });
  expect(hostResponse.status).toBe(201);
  const host = (await hostResponse.json()) as Session;
  const guestResponse = await request(`/rooms/${host.room.code}/join`, "POST", {
    name: "Edge guest",
  });
  expect(guestResponse.status).toBe(201);
  const guest = (await guestResponse.json()) as Session;
  await command(host, { type: "ready", ready: true });
  await command(guest, { type: "ready", ready: true });
  await command(host, { type: "start" });
  await command(host, { type: "submit_arena", arena: createSquareArena(9) });
  await command(guest, { type: "submit_arena", arena: null });
  const state = await command(guest, {
    type: "choose_order",
    firstPlayerId: host.playerId,
  });
  return { host, guest, state };
}
async function setPastDeadline(state: RoomState): Promise<void> {
  const deadline = Date.now() - 1_000;
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE rooms SET state_json=json_set(state_json,'$.deadline',?) WHERE id=?",
    ).bind(deadline, state.id),
    env.DB.prepare("UPDATE rounds SET deadline=? WHERE id=?").bind(
      deadline,
      state.id,
    ),
  ]);
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

describe("persistent deadlines and transactional recovery", () => {
  it("expires a turn via an alarm after eviction and never eliminates twice", async () => {
    const { host, guest, state } = await playing();
    await setPastDeadline(state);
    const stub = env.ROOMS.getByName(state.id);
    await evictDurableObject(stub);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    const expired = await snapshot(host);
    expect(expired.phase).toBe("finished");
    expect(expired.winnerId).toBe(guest.playerId);
    expect(expired.revision).toBe(state.revision + 1);
    // A finished room still has an inactivity alarm.
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect((await snapshot(host)).revision).toBe(expired.revision);
    const count = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM round_events WHERE room_id=? AND event_type='deadline'",
    )
      .bind(state.id)
      .first<{ count: number }>();
    expect(count!.count).toBe(1);
  });

  it("commits expiry before rejecting a command based on the old revision", async () => {
    const { host, guest, state } = await playing();
    await setPastDeadline(state);
    const response = await request(
      `/rooms/${state.code}/commands`,
      "POST",
      {
        commandId: crypto.randomUUID(),
        expectedRevision: state.revision,
        action: { type: "place", pieces: [{ x: 0, y: 0, color: "A" }] },
      },
      host.token,
    );
    expect(response.status).toBe(409);
    const current = await snapshot(host);
    expect(current.winnerId).toBe(guest.playerId);
    expect(current.pieces).toHaveLength(0);
    expect(current.revision).toBe(state.revision + 1);
  });

  it("rolls back every statement of a truly stale D1 batch, including earlier inserts", async () => {
    const { host, guest, state } = await playing();
    const staleAction: GameAction = {
      type: "place",
      pieces: [{ x: 4, y: 4, color: "P" }],
    };
    const staleAfter = applyCommand(
      state,
      host.playerId,
      staleAction,
      Date.now(),
    );
    await command(host, {
      type: "place",
      pieces: [{ x: 0, y: 0, color: "A" }],
    });
    const latest = await command(guest, {
      type: "place",
      pieces: [
        { x: 1, y: 0, color: "B" },
        { x: 2, y: 0, color: "C" },
      ],
    });
    const commandId = crypto.randomUUID();
    const sentinel = crypto.randomUUID();
    await expect(
      commitMutation(
        env.DB,
        state,
        staleAfter,
        {
          commandId,
          actorId: host.playerId,
          action: staleAction,
          fingerprint: "stale",
          now: Date.now(),
        },
        [
          env.DB.prepare(
            "INSERT INTO rate_limits(key,hits,expires_at) VALUES (?,1,?)",
          ).bind(sentinel, Date.now() + 60_000),
        ],
      ),
    ).rejects.toThrow("stale_revision");
    expect(await snapshot(host)).toEqual(latest);
    expect(
      await env.DB.prepare("SELECT key FROM rate_limits WHERE key=?")
        .bind(sentinel)
        .first(),
    ).toBeNull();
    expect(
      await env.DB.prepare(
        "SELECT command_id FROM command_receipts WHERE room_id=? AND command_id=?",
      )
        .bind(state.id, commandId)
        .first(),
    ).toBeNull();
    const pieces = await env.DB.prepare(
      "SELECT color FROM round_pieces WHERE round_id=? ORDER BY color",
    )
      .bind(state.id)
      .all<{ color: string }>();
    expect(pieces.results.map((piece) => piece.color)).toEqual(["A", "B", "C"]);
  });

  it("persists proof drafts independently of ordinary pieces and restores them on reconnect", async () => {
    const { host, guest } = await playing();
    await command(host, {
      type: "place",
      pieces: [{ x: 0, y: 0, color: "A" }],
    });
    const challenged = await command(guest, { type: "challenge" });
    const proof: Proof = {
      partners: [{ x: 5, y: 0, color: "A" }],
      paths: [
        {
          color: "A",
          cells: Array.from({ length: 6 }, (_, x) => ({ x, y: 0 })),
        },
      ],
    };
    const draft = await command(host, { type: "save_proof", proof });
    expect(draft.deadline).toBe(challenged.deadline);
    await evictDurableObject(env.ROOMS.getByName(draft.id));
    expect((await snapshot(host)).proof).toEqual(proof);
    const attempt = await env.DB.prepare(
      "SELECT proof_json,submitted FROM proof_attempts WHERE room_id=? AND revision=?",
    )
      .bind(draft.id, draft.revision)
      .first<{ proof_json: string; submitted: number }>();
    expect(JSON.parse(attempt!.proof_json)).toEqual(proof);
    expect(attempt!.submitted).toBe(0);
    const pathCells = await env.DB.prepare(
      "SELECT step,x,y FROM proof_path_cells WHERE room_id=? AND revision=? AND color=? ORDER BY step",
    )
      .bind(draft.id, draft.revision, "A")
      .all<{ step: number; x: number; y: number }>();
    expect(pathCells.results).toEqual(
      Array.from({ length: 6 }, (_, x) => ({ step: x, x, y: 0 })),
    );
    const pieces = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM round_pieces WHERE round_id=?",
    )
      .bind(draft.id)
      .first<{ count: number }>();
    expect(pieces!.count).toBe(1);
  });

  it("provides ordered, authenticated replay pages without skipping revisions", async () => {
    const { host, state } = await playing();
    await command(host, {
      type: "place",
      pieces: [{ x: 0, y: 0, color: "A" }],
    });
    expect((await request(`/rooms/${state.code}/events`)).status).toBe(401);
    const response = await request(
      `/rooms/${state.code}/events?after=-1&limit=2`,
      "GET",
      undefined,
      host.token,
    );
    expect(response.status).toBe(200);
    const first = (await response.json()) as {
      events: { revision: number; room: RoomState }[];
      nextAfter: number;
    };
    expect(first.events.map((event) => event.revision)).toEqual([0, 1]);
    expect(first.nextAfter).toBe(1);
    expect(first.events[0]!.room.phase).toBe("lobby");
    const nextResponse = await request(
      `/rooms/${state.code}/events?after=${first.nextAfter}&limit=25`,
      "GET",
      undefined,
      host.token,
    );
    const second = (await nextResponse.json()) as {
      events: { revision: number }[];
      nextAfter: number | null;
    };
    expect(second.events[0]!.revision).toBe(2);
    expect(second.nextAfter).toBeNull();
    expect(
      (
        await request(
          `/rooms/${state.code}/events?limit=1000`,
          "GET",
          undefined,
          host.token,
        )
      ).status,
    ).toBe(400);
  });

  it("deletes expired gameplay and credentials while preserving a live room", async () => {
    const { host, guest } = await playing();
    await command(host, {
      type: "place",
      pieces: [{ x: 0, y: 0, color: "A" }],
    });
    await command(guest, { type: "challenge" });
    const draft = await command(host, {
      type: "save_proof",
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
    expect(
      (await request(`/rooms/${draft.code}/ticket`, "POST", {}, host.token))
        .status,
    ).toBe(200);
    const liveResponse = await request("/rooms", "POST", {
      name: "Retained player",
    });
    expect(liveResponse.status).toBe(201);
    const live = (await liveResponse.json()) as Session;
    const orphanId = crypto.randomUUID();
    const expiredRateKey = crypto.randomUUID();
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("UPDATE rooms SET expires_at=? WHERE id=?").bind(
        now - 1,
        draft.id,
      ),
      env.DB.prepare(
        "INSERT INTO players(id,name,created_at) VALUES (?,?,?)",
      ).bind(orphanId, "Orphan", now),
      env.DB.prepare(
        "INSERT INTO rate_limits(key,hits,expires_at) VALUES (?,1,?)",
      ).bind(expiredRateKey, now - 1),
    ]);
    const result = await cleanExpiredData(env.DB, now);
    expect(result.roomsDeleted).toBe(1);
    expect(result.sessionsDeleted).toBeGreaterThanOrEqual(2);
    expect(result.ticketsDeleted).toBeGreaterThanOrEqual(1);
    expect(result.playersDeleted).toBeGreaterThanOrEqual(3);
    for (const table of [
      "room_players",
      "sessions",
      "websocket_tickets",
      "rounds",
      "arena_submissions",
      "round_events",
      "command_receipts",
      "turns",
      "challenges",
      "proof_attempts",
      "proof_paths",
      "proof_path_cells",
      "proof_partners",
    ]) {
      expect(
        await env.DB.prepare(
          `SELECT COUNT(*) AS count FROM ${table} WHERE room_id=?`,
        )
          .bind(draft.id)
          .first("count"),
      ).toBe(0);
    }
    for (const table of ["round_cells", "round_pieces"]) {
      expect(
        await env.DB.prepare(
          `SELECT COUNT(*) AS count FROM ${table} WHERE round_id=?`,
        )
          .bind(draft.id)
          .first("count"),
      ).toBe(0);
    }
    expect(
      await env.DB.prepare("SELECT id FROM players WHERE id IN (?,?,?)")
        .bind(host.playerId, guest.playerId, orphanId)
        .first(),
    ).toBeNull();
    expect(
      await env.DB.prepare("SELECT key FROM rate_limits WHERE key=?")
        .bind(expiredRateKey)
        .first(),
    ).toBeNull();
    expect((await snapshot(live)).players[0]!.id).toBe(live.playerId);
    expect(
      (await request(`/rooms/${draft.code}`, "GET", undefined, host.token))
        .status,
    ).toBe(404);
    expect((await cleanExpiredData(env.DB, now)).roomsDeleted).toBe(0);
  });
});

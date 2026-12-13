import { DurableObject } from "cloudflare:workers";
import {
  applyCommand,
  commandSchema,
  createRoomState,
  expireTurn,
  MAX_PLAYERS,
  previewSchema,
  isCellOnBoard,
  validateProofDraft,
  type Player,
  type RoomState,
} from "@color-link/shared";
import { hash, randomInt, sessionToken } from "../lib/crypto";
import { errorResponse, HttpError } from "../lib/errors";
import { readJson } from "../lib/input";
import {
  commitMutation,
  eventStatements,
  existingReceipt,
} from "../repositories/events";
import { projectionStatements } from "../repositories/projections";
import { insertRoomStatement, loadRoom } from "../repositories/rooms";
import { sessionStatement } from "../repositories/sessions";
import { consumeTicket } from "../repositories/tickets";

export function markActivity(room: RoomState, now: number) {
  room.hasPlayed = !!room.hasPlayed || room.phase !== "lobby";
  room.idleUntil = now + (room.hasPlayed ? 10 : 20) * 60_000;
}

function wakeAt(room: RoomState) {
  return Math.min(room.deadline ?? Infinity, room.idleUntil!);
}

export class RoomDurableObject extends DurableObject<Env> {
  private pending: Promise<unknown> = Promise.resolve();
  // Shared by all sockets belonging to the same player, before the D1 queue.
  private socketBudgets = new Map<string, { start: number; count: number }>();
  private lastBudgetCleanup = 0;
  private lastInput = 0;

  private allowSocketMessage(playerId: string, now: number): boolean {
    if (now - this.lastBudgetCleanup >= 60_000) {
      for (const [id, budget] of this.socketBudgets)
        if (now - budget.start >= 1_000) this.socketBudgets.delete(id);
      this.lastBudgetCleanup = now;
    }
    const budget = this.socketBudgets.get(playerId);
    if (!budget || now - budget.start >= 1_000) {
      this.socketBudgets.set(playerId, { start: now, count: 1 });
      return true;
    }
    if (budget.count >= 30) return false;
    budget.count++;
    return true;
  }

  // All paths, including alarms, enter this queue. An await on D1 must never
  // allow another command to validate against the same revision.
  private serialized<T>(task: () => Promise<T>): Promise<T> {
    const next = this.pending.then(task, task);
    this.pending = next.catch(() => undefined);
    return next;
  }

  async fetch(request: Request): Promise<Response> {
    try {
      return await this.serialized(() => this.handle(request));
    } catch (error) {
      return errorResponse(error);
    }
  }

  private async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/initialize")
      return this.initialize(await readJson(request));
    const roomId = request.headers.get("x-room-id");
    if (!roomId)
      throw new HttpError(400, "ROOM_REQUIRED", "A room is required.");
    let room = await loadRoom(this.env.DB, roomId);
    room = await this.expireIfNecessary(room);

    if (url.pathname === "/join")
      return this.join(room, await readJson(request));
    if (url.pathname === "/socket")
      return this.connectWebSocket(room, url.searchParams.get("ticket") ?? "");
    if (
      url.pathname === "/snapshot" &&
      request.headers.get("x-viewer") === "1"
    ) {
      await this.schedule(room);
      return Response.json({ room });
    }
    const actorId = request.headers.get("x-player-id");
    if (!actorId || !room.players.some((player) => player.id === actorId)) {
      throw new HttpError(
        403,
        "NOT_A_MEMBER",
        "Join this room before playing.",
      );
    }
    if (url.pathname === "/snapshot") {
      await this.schedule(room);
      return Response.json({ room });
    }
    if (url.pathname === "/command") {
      const parsed = commandSchema.safeParse(await readJson(request));
      if (!parsed.success)
        throw new HttpError(
          400,
          "INVALID_COMMAND",
          parsed.error.issues[0]?.message ?? "Invalid command.",
        );
      const command = parsed.data;
      const fingerprint = await hash(JSON.stringify(command));
      const receipt = await existingReceipt(
        this.env.DB,
        room.id,
        command.commandId,
        actorId,
        fingerprint,
      );
      if (receipt) return Response.json({ room: receipt });
      if (command.expectedRevision !== room.revision) {
        throw new HttpError(
          409,
          "STALE_REVISION",
          "The room changed. Refresh your state and try again.",
        );
      }
      const next = applyCommand(
        room,
        actorId,
        command.action,
        Date.now(),
        randomInt,
      );
      next.hasPlayed = room.hasPlayed || room.phase !== "lobby";
      markActivity(next, Date.now());
      // Arm before commit: a crash after persistence still leaves a wake-up.
      // If commit fails, the alarm simply reloads the previous D1 state.
      await this.prepareDeadline(room, next);
      await commitMutation(this.env.DB, room, next, {
        commandId: command.commandId,
        actorId,
        action: command.action,
        fingerprint,
        now: Date.now(),
      });
      await this.reconcileDeadline(next);
      this.broadcast(next);
      return Response.json({ room: next });
    }
    throw new HttpError(404, "NOT_FOUND", "Unknown room operation.");
  }

  private async initialize(input: unknown): Promise<Response> {
    const data = input as { id: string; code: string; name: string; username?: string };
    const now = Date.now();
    const token = sessionToken();
    const player: Player = {
      id: crypto.randomUUID(),
      name: data.name,
      username: data.username,
      seat: 0,
      ready: false,
      eliminated: false,
    };
    const room = createRoomState(data.id, data.code, player);
    markActivity(room, now);
    await this.schedule(room);
    await this.env.DB.batch([
      this.env.DB.prepare(
        "INSERT INTO players(id,name,created_at) VALUES (?,?,?)",
      ).bind(player.id, player.name, now),
      insertRoomStatement(this.env.DB, room, now),
      sessionStatement(this.env.DB, room.id, player.id, await hash(token), now),
      ...eventStatements(this.env.DB, room, {
        commandId: "created",
        actorId: null,
        action: { type: "created" },
        fingerprint: "",
        now,
      }),
      ...projectionStatements(this.env.DB, room),
    ]);
    return Response.json({ room, playerId: player.id, token }, { status: 201 });
  }

  private async join(room: RoomState, input: unknown): Promise<Response> {
    if (room.phase !== "lobby")
      throw new HttpError(
        409,
        "ROOM_STARTED",
        "This game has already started.",
      );
    const activePlayers = room.players.filter(
      (candidate) => !candidate.eliminated,
    );
    if (activePlayers.length >= MAX_PLAYERS)
      throw new HttpError(
        409,
        "ROOM_FULL",
        `This room is full (${MAX_PLAYERS} active players).`,
      );
    const data = input as { name: string; username?: string };
    const now = Date.now();
    const token = sessionToken();
    const seat =
      Math.max(-1, ...room.players.map((candidate) => candidate.seat)) + 1;
    const player: Player = {
      id: crypto.randomUUID(),
      name: data.name,
      username: data.username,
      seat,
      ready: false,
      eliminated: false,
    };
    const next: RoomState = {
      ...room,
      hostId: activePlayers.length === 0 ? player.id : room.hostId,
      players: [...room.players, player],
      revision: room.revision + 1,
    };
    markActivity(next, now);
    await commitMutation(
      this.env.DB,
      room,
      next,
      {
        commandId: crypto.randomUUID(),
        actorId: player.id,
        action: { type: "join" },
        fingerprint: "",
        now,
      },
      [
        this.env.DB.prepare(
          "INSERT INTO players(id,name,created_at) VALUES (?,?,?)",
        ).bind(player.id, player.name, now),
        sessionStatement(
          this.env.DB,
          room.id,
          player.id,
          await hash(token),
          now,
        ),
      ],
    );
    await this.reconcileDeadline(next);
    this.broadcast(next);
    return Response.json(
      { room: next, playerId: player.id, token },
      { status: 201 },
    );
  }

  private async connectWebSocket(
    room: RoomState,
    ticket: string,
  ): Promise<Response> {
    const { playerId, viewer } = await consumeTicket(
      this.env.DB,
      room.id,
      ticket,
    );
    if (!viewer && !room.players.some((player) => player.id === playerId))
      throw new HttpError(
        403,
        "NOT_A_MEMBER",
        "You are not a member of this room.",
      );
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ roomId: room.id, playerId, viewer });
    server.send(JSON.stringify({ type: "state", room }));
    for (const peer of this.ctx.getWebSockets()) {
      if (peer !== server) {
        try {
          peer.send(JSON.stringify({ type: "preview-request" }));
        } catch {
          /* Reconnecting peer. */
        }
      }
    }
    await this.schedule(room);
    return new Response(null, { status: 101, webSocket: client });
  }

  private broadcast(room: RoomState): void {
    const message = JSON.stringify({ type: "state", room });
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(message);
      } catch {
        try {
          socket.close(1011, "Reconnect to synchronize.");
        } catch {
          /* Already closed. */
        }
      }
    }
  }

  private async schedule(room: RoomState): Promise<void> {
    await this.ctx.storage.put("roomId", room.id);
    await this.ctx.storage.setAlarm(Math.max(wakeAt(room), Date.now() + 1));
  }

  private async prepareDeadline(
    before: RoomState,
    next: RoomState,
  ): Promise<void> {
    await this.ctx.storage.put("roomId", next.id);
    // Keep the old alarm armed until persistence succeeds when the next state
    // clears its deadline. Failed D1 writes must not disable a running timer.
    const deadline = Math.min(wakeAt(before), wakeAt(next));
    await this.ctx.storage.setAlarm(Math.max(deadline, Date.now() + 1));
  }

  private async reconcileDeadline(room: RoomState): Promise<void> {
    try {
      await this.schedule(room);
    } catch (error) {
      // prepareDeadline already armed a wake-up before the commit. A leftover
      // alarm is safe: it reloads D1, and the next request retries reconciliation.
      console.error(
        JSON.stringify({
          event: "alarm_reconcile_failed",
          roomId: room.id,
          message:
            error instanceof Error ? error.message : "Unknown alarm error",
        }),
      );
    }
  }

  private async expireIfNecessary(room: RoomState): Promise<RoomState> {
    const now = Date.now();
    const next = expireTurn(room, now);
    if (next === room) return room;
    await this.prepareDeadline(room, next);
    await commitMutation(this.env.DB, room, next, {
      commandId: `deadline:${room.revision}`,
      actorId: null,
      action: { type: "deadline" },
      fingerprint: "",
      now,
    });
    await this.reconcileDeadline(next);
    this.broadcast(next);
    return next;
  }

  async alarm(): Promise<void> {
    await this.serialized(async () => {
      const roomId = await this.ctx.storage.get<string>("roomId");
      if (!roomId) return;
      try {
        const room = await this.expireIfNecessary(
          await loadRoom(this.env.DB, roomId),
        );
        await this.schedule(room);
      } catch (error) {
        if (error instanceof HttpError && error.status === 404) {
          for (const peer of this.ctx.getWebSockets()) peer.close(4001, "Room expired");
          return;
        }
        throw error;
      }
    });
  }

  async webSocketMessage(
    socket: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    if (typeof message !== "string" || message.length > 65_536) return;
    const attachment = socket.deserializeAttachment() as {
      roomId: string;
      playerId: string;
      viewer?: boolean;
    } | null;
    if (!attachment || !this.allowSocketMessage(attachment.playerId, Date.now())) return;
    if (message === "ping") {
      socket.send(JSON.stringify({ type: "pong" }));
      return;
    }
    if (attachment.viewer) return;
    await this.serialized(async () => {
      try {
        // Editing an arena or drawing a proof may take longer than the idle window.
        // Only explicit player input extends access. Reconnects and pings never do.
        if (message === "activity") {
          const now = Date.now();
          if (now - this.lastInput < 15_000) return;
          const room = await loadRoom(this.env.DB, attachment.roomId);
          if (!room.players.some(p => p.id === attachment.playerId && !p.eliminated)) return;
          markActivity(room, now);
          await this.env.DB.prepare("UPDATE rooms SET expires_at=? WHERE id=? AND expires_at>?")
            .bind(room.idleUntil, room.id, now).run();
          this.lastInput = now;
          // The earlier alarm reloads expires_at before deciding whether to close.
          return;
        }
        const parsed = previewSchema.safeParse(JSON.parse(message));
        if (!parsed.success) return;
        const room = await loadRoom(this.env.DB, attachment.roomId);
        const preview = parsed.data;
        if (
          room.revision !== preview.revision ||
          room.currentPlayerId !== attachment.playerId ||
          !room.arena ||
          room.players.find((player) => player.id === attachment.playerId)
            ?.eliminated ||
          (room.deadline !== null && room.deadline <= Date.now())
        )
          return;
        if (room.phase === "playing" && preview.pieces && !preview.proof) {
          const all = [...room.pieces, ...preview.pieces];
          if (
            preview.pieces.length > (room.turnNumber === 0 ? 1 : 2) ||
            new Set(preview.pieces.map((piece) => piece.color)).size !==
              preview.pieces.length ||
            new Set(all.map((piece) => `${piece.x},${piece.y}`)).size !==
              all.length ||
            preview.pieces.some(
              (piece) =>
                !isCellOnBoard(room.arena!, piece) ||
                all.filter((other) => other.color === piece.color).length > 2,
            )
          )
            return;
        } else if (room.phase === "proof" && preview.proof && !preview.pieces) {
          validateProofDraft(room.arena, room.pieces, preview.proof);
        } else return;
        const frame = JSON.stringify({
          ...preview,
          actorId: attachment.playerId,
        });
        for (const peer of this.ctx.getWebSockets()) {
          if (peer !== socket) {
            try {
              peer.send(frame);
            } catch {
              /* A reconnect receives the next preview. */
            }
          }
        }
      } catch {
        /* Invalid previews never alter authoritative game state. */
      }
    });
  }

  webSocketClose(socket: WebSocket, code: number, reason: string): void {
    const attachment = socket.deserializeAttachment() as {
      playerId: string;
    } | null;
    if (attachment) {
      for (const peer of this.ctx.getWebSockets()) {
        if (peer !== socket) {
          try {
            peer.send(
              JSON.stringify({
                type: "preview-reset",
                actorId: attachment.playerId,
              }),
            );
          } catch {
            /* Already disconnected. */
          }
        }
      }
    }
    try {
      if (
        code >= 1000 &&
        code <= 4999 &&
        ![1004, 1005, 1006, 1015].includes(code)
      )
        socket.close(code, reason);
      else socket.close();
    } catch {
      /* The peer may already be fully disconnected. */
    }
  }

  webSocketError(socket: WebSocket): void {
    try {
      socket.close(1011, "Reconnect to synchronize.");
    } catch {
      /* Already closed. */
    }
  }
}

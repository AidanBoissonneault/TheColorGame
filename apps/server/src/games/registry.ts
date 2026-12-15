import { poker } from "./poker";
import type { z } from "zod";
import type { BaseRoom, GameId, Player } from "@byaidan/sdk/contracts";
import type { Mutation } from "../repositories/events";
import { color } from "./color";
import { randomInt } from "../lib/crypto";

export interface PlatformRoom extends BaseRoom {
  // Legacy Color Game snapshots predate the registry.
  gameId?: GameId;
}
export type PlatformAction = { type: string };
interface Adapter<R extends PlatformRoom, A extends PlatformAction> {
  version: number;
  maxPlayers: number;
  create(id: string, code: string, host: Player): R;
  command: z.ZodType<{
    commandId: string;
    expectedRevision: number;
    action: A;
  }>;
  apply(
    room: R,
    actor: string,
    action: A,
    now: number,
    random: typeof randomInt,
  ): R;
  afterJoin?(room: R): R;
  expire?(room: R, now: number): R;
  preview?(room: R, actor: string, input: unknown): string | undefined;
  project(room: R, audience: string | null): R;
  replayAction(action: unknown, audience: string | null): unknown;
  events?(db: D1Database, room: R, mutation: Mutation): D1PreparedStatement[];
  projections?(db: D1Database, room: R, previous?: R): D1PreparedStatement[];
}

// Keep the concrete state and parsed action paired inside the adapter.
// Dispatch always uses the persisted game ID, never a client-supplied action type.
function register<R extends PlatformRoom, A extends PlatformAction>(
  game: Adapter<R, A>,
) {
  return {
    create: game.create,
    maxPlayers: game.maxPlayers,
    version: game.version,
    replayAction: game.replayAction,
    parse(input: unknown) {
      const parsed = game.command.safeParse(input);
      if (!parsed.success) return parsed;
      const command = parsed.data;
      return {
        success: true as const,
        data: command,
        run: (room: PlatformRoom, actor: string, now: number) =>
          game.apply(
            room as R,
            actor,
            command.action,
            now,
            randomInt,
          ) as PlatformRoom,
      };
    },
    afterJoin: (room: PlatformRoom): PlatformRoom =>
      game.afterJoin?.(room as R) ?? room,
    expire: (room: PlatformRoom, now: number): PlatformRoom =>
      game.expire?.(room as R, now) ?? room,
    preview: (room: PlatformRoom, actor: string, input: unknown) =>
      game.preview?.(room as R, actor, input),
    project: (room: PlatformRoom, audience: string | null) =>
      game.project(room as R, audience),
    events: (db: D1Database, room: PlatformRoom, mutation: Mutation) =>
      game.events?.(db, room as R, mutation) ?? [],
    projections: (
      db: D1Database,
      room: PlatformRoom,
      previous?: PlatformRoom,
    ) => game.projections?.(db, room as R, previous as R | undefined) ?? [],
  };
}

export const rules = {
  color: register(color),
  poker: register(poker),
} satisfies Record<GameId, unknown>;
export function adapter(room: PlatformRoom) {
  return rules[room.gameId ?? "color"];
}
export function project(room: PlatformRoom, audience: string | null) {
  return adapter(room).project(room, audience);
}

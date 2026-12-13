import type { GameId } from "@byaidan/platform/contracts";
import { adapter, type PlatformRoom as RoomState } from "../games/registry";
import { HttpError } from "../lib/errors";

export interface RoomRecord {
  id: string;
  code: string;
  game_id: GameId;
  expires_at: number;
}

export async function findRoom(
  db: D1Database,
  code: string,
  game?: GameId,
): Promise<RoomRecord> {
  const record = await db
    .prepare("SELECT game_id,id,code,expires_at FROM rooms WHERE code = ?")
    .bind(code)
    .first<RoomRecord>();
  if (
    !record ||
    (game && game !== record.game_id) ||
    record.expires_at <= Date.now()
  )
    throw new HttpError(
      404,
      "ROOM_NOT_FOUND",
      "That room could not be found or has expired.",
    );
  return record;
}

export async function loadRoom(db: D1Database, id: string): Promise<RoomState> {
  const record = await db
    .prepare(
      "SELECT game_id,rules_version,state_json,expires_at FROM rooms WHERE id = ?",
    )
    .bind(id)
    .first<
      Pick<RoomRecord, "game_id" | "expires_at"> & {
        rules_version: number;
        state_json: string;
      }
    >();
  if (!record || record.expires_at <= Date.now())
    throw new HttpError(
      404,
      "ROOM_NOT_FOUND",
      "That room could not be found or has expired.",
    );
  const room: RoomState = JSON.parse(record.state_json);
  if (
    record.rules_version !== adapter(room).version ||
    (room.gameId ?? "color") !== record.game_id
  )
    throw new HttpError(409, "RULES_VERSION", "Unsupported game version.");
  return { ...room, idleUntil: record.expires_at };
}

export function insertRoomStatement(
  db: D1Database,
  room: RoomState,
  now: number,
): D1PreparedStatement {
  return db
    .prepare(
      "INSERT INTO rooms(game_id,rules_version,id,code,host_id,revision,phase,state_json,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
    )
    .bind(
      room.gameId ?? "color",
      adapter(room).version,
      room.id,
      room.code,
      room.hostId,
      room.revision,
      room.phase,
      JSON.stringify(room),
      now,
      room.idleUntil,
    );
}

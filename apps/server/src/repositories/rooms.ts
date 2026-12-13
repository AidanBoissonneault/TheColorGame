import type { RoomState } from "@color-link/shared";
import { HttpError } from "../lib/errors";

export interface RoomRecord {
  id: string;
  code: string;
  state_json: string;
  revision: number;
  expires_at: number;
}

export async function findRoom(
  db: D1Database,
  code: string,
): Promise<RoomRecord> {
  const record = await db
    .prepare(
      "SELECT id,code,state_json,revision,expires_at FROM rooms WHERE code = ?",
    )
    .bind(code)
    .first<RoomRecord>();
  if (!record || record.expires_at <= Date.now())
    throw new HttpError(
      404,
      "ROOM_NOT_FOUND",
      "That room could not be found or has expired.",
    );
  return record;
}

export async function loadRoom(db: D1Database, id: string): Promise<RoomState> {
  const record = await db
    .prepare("SELECT state_json,expires_at FROM rooms WHERE id = ?")
    .bind(id)
    .first<Pick<RoomRecord, "state_json" | "expires_at">>();
  if (!record || record.expires_at <= Date.now())
    throw new HttpError(
      404,
      "ROOM_NOT_FOUND",
      "That room could not be found or has expired.",
    );
  return { ...JSON.parse(record.state_json), idleUntil: record.expires_at };
}

export function insertRoomStatement(
  db: D1Database,
  room: RoomState,
  now: number,
): D1PreparedStatement {
  return db
    .prepare(
      "INSERT INTO rooms(id,code,host_id,revision,phase,state_json,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?)",
    )
    .bind(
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

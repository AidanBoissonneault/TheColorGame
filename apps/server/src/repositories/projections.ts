import type { PlatformRoom as RoomState } from "../games/registry";
import { adapter } from "../games/registry";
// Each projection is committed in the same batch as the authoritative snapshot/event.
// JSON table functions keep statement counts bounded for 32x32 boards.
export function projectionStatements(
  db: D1Database,
  state: RoomState,
  previous?: RoomState,
): D1PreparedStatement[] {
  const json = JSON.stringify(state);
  const statements = [
    db.prepare("DELETE FROM room_players WHERE room_id = ?").bind(state.id),
    db
      .prepare(
        `INSERT INTO room_players(room_id,player_id,seat,ready,eliminated)
      SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.seat'),json_extract(value,'$.ready'),json_extract(value,'$.eliminated')
      FROM json_each(?,'$.players')`,
      )
      .bind(state.id, json),
  ];
  statements.push(...adapter(state).projections(db, state, previous));
  return statements;
}

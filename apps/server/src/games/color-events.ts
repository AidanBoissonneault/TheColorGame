import type { RoomState, GameAction } from "../../../the-color-game/src/room";
import type { Mutation } from "../repositories/events";

export function colorEvents(
  db: D1Database,
  state: RoomState,
  mutation: Mutation,
) {
  const detail = mutation.action as
    | GameAction
    | { type: "join" | "created" | "deadline" };
  const action = JSON.stringify(detail);
  const statements: D1PreparedStatement[] = [];
  if (
    detail.type === "place" ||
    detail.type === "recover" ||
    detail.type === "forfeit"
  ) {
    statements.push(
      db
        .prepare(
          "INSERT INTO turns(room_id,revision,actor_id,turn_number,action_json,created_at) VALUES (?,?,?,?,?,?)",
        )
        .bind(
          state.id,
          state.revision,
          mutation.actorId,
          state.turnNumber,
          action,
          mutation.now,
        ),
    );
  }
  if (detail.type === "challenge") {
    statements.push(
      db
        .prepare(
          "INSERT INTO challenges(room_id,revision,challenger_id,defender_id,created_at) VALUES (?,?,?,?,?)",
        )
        .bind(
          state.id,
          state.revision,
          state.challenge?.challengerId ?? null,
          state.challenge?.defenderId ?? null,
          mutation.now,
        ),
    );
  }
  if (detail.type === "save_proof" || detail.type === "submit_proof") {
    const proofJson = JSON.stringify(detail.proof);
    statements.push(
      db
        .prepare(
          "INSERT INTO proof_attempts(room_id,revision,actor_id,submitted,proof_json,created_at) VALUES (?,?,?,?,?,?)",
        )
        .bind(
          state.id,
          state.revision,
          mutation.actorId,
          detail.type === "submit_proof" ? 1 : 0,
          proofJson,
          mutation.now,
        ),
    );
    statements.push(
      db
        .prepare(
          `INSERT INTO proof_paths(room_id,revision,color)
        SELECT ?,?,json_extract(value,'$.color') FROM json_each(?,'$.paths')`,
        )
        .bind(state.id, state.revision, proofJson),
      db
        .prepare(
          `INSERT INTO proof_path_cells(room_id,revision,color,step,x,y)
        SELECT ?,?,json_extract(path.value,'$.color'),CAST(cell.key AS INTEGER),json_extract(cell.value,'$.x'),json_extract(cell.value,'$.y')
        FROM json_each(?,'$.paths') AS path CROSS JOIN json_each(path.value,'$.cells') AS cell`,
        )
        .bind(state.id, state.revision, proofJson),
      db
        .prepare(
          `INSERT INTO proof_partners(room_id,revision,color,x,y)
        SELECT ?,?,json_extract(value,'$.color'),json_extract(value,'$.x'),json_extract(value,'$.y')
        FROM json_each(?,'$.partners')`,
        )
        .bind(state.id, state.revision, proofJson),
    );
  }
  return statements;
}

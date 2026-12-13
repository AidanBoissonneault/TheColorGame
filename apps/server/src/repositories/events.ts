import type { GameAction, RoomState } from "@color-link/shared";
import { HttpError } from "../lib/errors";
import { projectionStatements } from "./projections";

export interface Mutation {
  commandId: string;
  actorId: string | null;
  action: GameAction | { type: "join" | "created" | "deadline" };
  fingerprint: string;
  now: number;
}

export async function existingReceipt(
  db: D1Database,
  roomId: string,
  commandId: string,
  actorId: string,
  fingerprint: string,
): Promise<RoomState | null> {
  const receipt = await db
    .prepare(
      "SELECT actor_id,fingerprint,state_json FROM command_receipts WHERE room_id = ? AND command_id = ?",
    )
    .bind(roomId, commandId)
    .first<{ actor_id: string; fingerprint: string; state_json: string }>();
  if (!receipt) return null;
  if (receipt.actor_id !== actorId || receipt.fingerprint !== fingerprint) {
    throw new HttpError(
      409,
      "COMMAND_ID_REUSED",
      "A command ID cannot be reused for a different action.",
    );
  }
  return JSON.parse(receipt.state_json) as RoomState;
}

export function eventStatements(
  db: D1Database,
  state: RoomState,
  mutation: Mutation,
): D1PreparedStatement[] {
  const action = JSON.stringify(mutation.action);
  const statements = [
    db
      .prepare(
        "INSERT INTO round_events(room_id,revision,actor_id,event_type,action_json,state_json,created_at) VALUES (?,?,?,?,?,?,?)",
      )
      .bind(
        state.id,
        state.revision,
        mutation.actorId,
        mutation.action.type,
        action,
        JSON.stringify(state),
        mutation.now,
      ),
  ];
  if (mutation.actorId) {
    statements.push(
      db
        .prepare(
          "INSERT INTO command_receipts(room_id,command_id,actor_id,fingerprint,revision,state_json,created_at) VALUES (?,?,?,?,?,?,?)",
        )
        .bind(
          state.id,
          mutation.commandId,
          mutation.actorId,
          mutation.fingerprint,
          state.revision,
          JSON.stringify(state),
          mutation.now,
        ),
    );
  }
  if (
    mutation.action.type === "place" ||
    mutation.action.type === "recover" ||
    mutation.action.type === "forfeit"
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
  if (mutation.action.type === "challenge") {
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
  if (
    mutation.action.type === "save_proof" ||
    mutation.action.type === "submit_proof"
  ) {
    const proofJson = JSON.stringify(mutation.action.proof);
    statements.push(
      db
        .prepare(
          "INSERT INTO proof_attempts(room_id,revision,actor_id,submitted,proof_json,created_at) VALUES (?,?,?,?,?,?)",
        )
        .bind(
          state.id,
          state.revision,
          mutation.actorId,
          mutation.action.type === "submit_proof" ? 1 : 0,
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

export async function commitMutation(
  db: D1Database,
  before: RoomState,
  after: RoomState,
  mutation: Mutation,
  extra: D1PreparedStatement[] = [],
): Promise<void> {
  await db.batch([
    ...extra,
    db
      .prepare(
        "UPDATE rooms SET host_id=?,revision=?,phase=?,state_json=?,expires_at=? WHERE id=? AND revision=?",
      )
      .bind(
        after.hostId,
        after.revision,
        after.phase,
        JSON.stringify(after),
        after.idleUntil,
        before.id,
        before.revision,
      ),
    // A trigger aborts this entire transaction if the UPDATE did not install the
    // expected revision, so projections and receipts cannot partially commit.
    ...eventStatements(db, after, mutation),
    ...projectionStatements(db, after, before),
  ]);
}

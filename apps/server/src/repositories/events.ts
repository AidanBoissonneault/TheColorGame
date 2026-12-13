import type { PlatformAction as GameAction, PlatformRoom as RoomState } from "../games/registry";
import { adapter } from "../games/registry";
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
  statements.push(...adapter(state).events(db, state, mutation));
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

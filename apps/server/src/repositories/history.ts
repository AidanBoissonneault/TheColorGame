import { adapter, project } from "../games/registry";
import { HttpError } from "../lib/errors";

interface EventRecord {
  revision: number;
  actor_id: string | null;
  event_type: string;
  action_json: string;
  state_json: string;
  created_at: number;
}

export async function readHistory(
  db: D1Database,
  roomId: string,
  rawAfter?: string,
  rawLimit?: string,
  audience: string | null = null,
) {
  const after = rawAfter === undefined ? -1 : Number(rawAfter);
  const limit = rawLimit === undefined ? 10 : Number(rawLimit);
  if (
    !Number.isSafeInteger(after) ||
    after < -1 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 25
  ) {
    throw new HttpError(
      400,
      "INVALID_PAGINATION",
      "Use an integer after revision and a page size from 1 to 25.",
    );
  }
  const result = await db
    .prepare(
      `SELECT revision,actor_id,event_type,action_json,state_json,created_at
    FROM round_events WHERE room_id=? AND revision>? ORDER BY revision LIMIT ?`,
    )
    .bind(roomId, after, limit + 1)
    .all<EventRecord>();
  const records = result.results.slice(0, limit);
  return {
    events: records.map((record) => {
      const room = JSON.parse(record.state_json);
      return {
        revision: record.revision,
        actorId: record.actor_id,
        type: record.event_type,
        action: adapter(room).replayAction(
          JSON.parse(record.action_json),
          audience,
        ),
        room: project(room, room.gameId === "poker" ? null : audience),
        createdAt: record.created_at,
      };
    }),
    nextAfter: result.results.length > limit ? records.at(-1)!.revision : null,
  };
}

import type { RoomState } from "@color-link/shared";

// Each projection is committed in the same batch as the authoritative snapshot/event.
// JSON table functions keep statement counts bounded for 32x32 boards.
export function colorProjections(
  db: D1Database,
  state: RoomState,
  previous?: RoomState,
): D1PreparedStatement[] {
  const json = JSON.stringify(state);
  const statements = [
    db
      .prepare(
        `INSERT INTO rounds(id,room_id,phase,turn_number,current_player_id,previous_player_id,chooser_id,deadline,winner_id,arena_json,order_json,initial_player_count)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET phase=excluded.phase,turn_number=excluded.turn_number,
      current_player_id=excluded.current_player_id,previous_player_id=excluded.previous_player_id,chooser_id=excluded.chooser_id,
      deadline=excluded.deadline,winner_id=excluded.winner_id,arena_json=excluded.arena_json,order_json=excluded.order_json,initial_player_count=excluded.initial_player_count`,
      )
      .bind(
        state.id,
        state.id,
        state.phase,
        state.turnNumber,
        state.currentPlayerId,
        state.previousPlayerId,
        state.chooserId,
        state.deadline,
        state.winnerId,
        state.arena ? JSON.stringify(state.arena) : null,
        JSON.stringify(state.order),
        state.initialPlayerCount,
      ),
  ];
  // Turn order freezes the roster at first play. Ignore setup exits and
  // subsequent events on the results screen. Count each account once.
  if (state.phase === "finished" && previous && previous.phase !== "finished" && state.order.length) {
    statements.push(
      db.prepare(
        `INSERT INTO game_stats(user_id, game_id, played, wins)
         SELECT user_id, 'color', 1, MAX(id IS ?)
         FROM players WHERE user_id IS NOT NULL AND id IN (SELECT value FROM json_each(?))
         GROUP BY user_id
         ON CONFLICT(user_id, game_id) DO UPDATE SET
           played = played + 1, wins = wins + excluded.wins`,
      ).bind(state.winnerId, JSON.stringify(state.order)),
    );
  }
  // Remove pieces before replacing geometry to satisfy the composite FK.
  statements.push(
    db.prepare("DELETE FROM round_pieces WHERE round_id = ?").bind(state.id),
  );
  if (
    !previous ||
    JSON.stringify(previous.arena) !== JSON.stringify(state.arena)
  ) {
    statements.push(
      db.prepare("DELETE FROM round_cells WHERE round_id = ?").bind(state.id),
      db
        .prepare(
          `INSERT INTO round_cells(round_id,x,y)
        SELECT ?,json_extract(value,'$.x'),json_extract(value,'$.y') FROM json_each(?,'$.arena.cells')`,
        )
        .bind(state.id, json),
    );
  }
  statements.push(
    db
      .prepare(
        `INSERT INTO round_pieces(round_id,x,y,color)
    SELECT ?,json_extract(value,'$.x'),json_extract(value,'$.y'),json_extract(value,'$.color') FROM json_each(?,'$.pieces')`,
      )
      .bind(state.id, json),
  );
  if (
    !previous ||
    JSON.stringify(previous.submissions) !== JSON.stringify(state.submissions)
  ) {
    // A player's submission becomes immutable once setup leaves arena_submission.
    statements.push(
      db
        .prepare("DELETE FROM arena_submissions WHERE room_id = ?")
        .bind(state.id),
    );
    for (const [playerId, arena] of Object.entries(state.submissions)) {
      statements.push(
        db
          .prepare(
            "INSERT INTO arena_submissions(room_id,player_id,skipped,arena_json) VALUES (?,?,?,?)",
          )
          .bind(
            state.id,
            playerId,
            arena === null ? 1 : 0,
            arena === null ? null : JSON.stringify(arena),
          ),
      );
    }
  }
  return statements;
}

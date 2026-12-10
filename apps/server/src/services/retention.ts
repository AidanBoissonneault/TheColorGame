export interface CleanupResult {
  roomsDeleted: number;
  sessionsDeleted: number;
  ticketsDeleted: number;
  rateLimitsDeleted: number;
  playersDeleted: number;
}

const ROOM_BATCH_SIZE = 100;

/** Remove expired D1 records; valid rooms and their players are never selected. */
export async function cleanExpiredData(
  db: D1Database,
  now = Date.now(),
): Promise<CleanupResult> {
  const totals: CleanupResult = {
    roomsDeleted: 0,
    sessionsDeleted: 0,
    ticketsDeleted: 0,
    rateLimitsDeleted: 0,
    playersDeleted: 0,
  };
  while (true) {
    const expired = await db
      .prepare(
        "SELECT id FROM rooms WHERE expires_at <= ? ORDER BY expires_at,id LIMIT ?",
      )
      .bind(now, ROOM_BATCH_SIZE)
      .all<{ id: string }>();
    const ids = expired.results.map((room) => room.id);
    if (ids.length === 0) break;
    const placeholders = ids.map(() => "?").join(",");
    const roomFilter = `room_id IN (${placeholders})`;
    const roundFilter = `round_id IN (SELECT id FROM rounds WHERE ${roomFilter})`;
    // Children precede parents. Every deletion for this batch is one D1
    // transaction, including immutable events, receipts and proof geometry.
    const results = await db.batch([
      ...[
        "proof_path_cells",
        "proof_paths",
        "proof_partners",
        "proof_attempts",
        "challenges",
        "turns",
        "command_receipts",
        "round_events",
        "arena_submissions",
      ].map((table) =>
        db.prepare(`DELETE FROM ${table} WHERE ${roomFilter}`).bind(...ids),
      ),
      db.prepare(`DELETE FROM round_pieces WHERE ${roundFilter}`).bind(...ids),
      db.prepare(`DELETE FROM round_cells WHERE ${roundFilter}`).bind(...ids),
      db.prepare(`DELETE FROM rounds WHERE ${roomFilter}`).bind(...ids),
      db
        .prepare(`DELETE FROM websocket_tickets WHERE ${roomFilter}`)
        .bind(...ids),
      db.prepare(`DELETE FROM sessions WHERE ${roomFilter}`).bind(...ids),
      db.prepare(`DELETE FROM room_players WHERE ${roomFilter}`).bind(...ids),
      db
        .prepare(`DELETE FROM rooms WHERE id IN (${placeholders})`)
        .bind(...ids),
    ]);
    totals.ticketsDeleted += results[12]!.meta.changes;
    totals.sessionsDeleted += results[13]!.meta.changes;
    totals.roomsDeleted += results[15]!.meta.changes;
  }

  const ancillary = await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
    db.prepare("DELETE FROM websocket_tickets WHERE expires_at <= ?").bind(now),
    db.prepare("DELETE FROM rate_limits WHERE expires_at <= ?").bind(now),
    db.prepare(`DELETE FROM players WHERE
      NOT EXISTS (SELECT 1 FROM room_players WHERE player_id=players.id)
      AND NOT EXISTS (SELECT 1 FROM rooms WHERE host_id=players.id)
      AND NOT EXISTS (SELECT 1 FROM sessions WHERE player_id=players.id)
      AND NOT EXISTS (SELECT 1 FROM command_receipts WHERE actor_id=players.id)
      AND NOT EXISTS (SELECT 1 FROM arena_submissions WHERE player_id=players.id)
      AND NOT EXISTS (SELECT 1 FROM websocket_tickets WHERE player_id=players.id)`),
  ]);
  totals.sessionsDeleted += ancillary[0]!.meta.changes;
  totals.ticketsDeleted += ancillary[1]!.meta.changes;
  totals.rateLimitsDeleted += ancillary[2]!.meta.changes;
  totals.playersDeleted += ancillary[3]!.meta.changes;
  return totals;
}

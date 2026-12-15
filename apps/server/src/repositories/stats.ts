import type { GameId } from "@byaidan/sdk/contracts";

export function resultStatement(
  db: D1Database,
  game: GameId,
  winner: string | null,
  roster: string[],
) {
  return db
    .prepare(
      `INSERT INTO game_stats(user_id, game_id, played, wins)
         SELECT user_id, ?, 1, MAX(id IS ?)
         FROM players WHERE user_id IS NOT NULL AND id IN (SELECT value FROM json_each(?))
         GROUP BY user_id
         ON CONFLICT(user_id, game_id) DO UPDATE SET
           played = played + 1, wins = wins + excluded.wins`,
    )
    .bind(game, winner, JSON.stringify(roster));
}

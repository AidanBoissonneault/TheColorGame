-- Existing rooms and snapshots predate the game registry.
ALTER TABLE rooms ADD COLUMN game_id TEXT NOT NULL DEFAULT 'color';
ALTER TABLE rooms ADD COLUMN rules_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE players ADD COLUMN user_id TEXT REFERENCES user(id) ON DELETE SET NULL;
CREATE INDEX players_user ON players(user_id);
CREATE INDEX rooms_game_expiry ON rooms(game_id, expires_at);

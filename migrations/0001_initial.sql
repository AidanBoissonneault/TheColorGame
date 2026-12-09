PRAGMA foreign_keys = ON;

CREATE TABLE players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 24),
  created_at INTEGER NOT NULL
);

CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  host_id TEXT NOT NULL REFERENCES players(id),
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0),
  phase TEXT NOT NULL,
  state_json TEXT NOT NULL CHECK(json_valid(state_json)),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id),
  player_id TEXT NOT NULL REFERENCES players(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_room ON sessions(room_id,player_id);

CREATE TABLE room_players (
  room_id TEXT NOT NULL REFERENCES rooms(id),
  player_id TEXT NOT NULL REFERENCES players(id),
  seat INTEGER NOT NULL,
  ready INTEGER NOT NULL CHECK(ready IN (0,1)),
  eliminated INTEGER NOT NULL CHECK(eliminated IN (0,1)),
  PRIMARY KEY(room_id,player_id),
  UNIQUE(room_id,seat)
);

CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL UNIQUE REFERENCES rooms(id),
  phase TEXT NOT NULL,
  turn_number INTEGER NOT NULL,
  current_player_id TEXT,
  previous_player_id TEXT,
  chooser_id TEXT,
  deadline INTEGER,
  winner_id TEXT,
  arena_json TEXT CHECK(arena_json IS NULL OR json_valid(arena_json)),
  order_json TEXT NOT NULL CHECK(json_valid(order_json)),
  initial_player_count INTEGER NOT NULL
);
CREATE INDEX rounds_deadline ON rounds(deadline) WHERE deadline IS NOT NULL;

CREATE TABLE arena_submissions (
  room_id TEXT NOT NULL REFERENCES rooms(id),
  player_id TEXT NOT NULL REFERENCES players(id),
  skipped INTEGER NOT NULL CHECK(skipped IN (0,1)),
  arena_json TEXT CHECK(arena_json IS NULL OR json_valid(arena_json)),
  PRIMARY KEY(room_id,player_id)
);

CREATE TABLE round_cells (
  round_id TEXT NOT NULL REFERENCES rounds(id),
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  PRIMARY KEY(round_id,x,y)
);
CREATE TABLE round_pieces (
  round_id TEXT NOT NULL REFERENCES rounds(id),
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  color TEXT NOT NULL CHECK(length(color)=1 AND color BETWEEN 'A' AND 'Z'),
  PRIMARY KEY(round_id,x,y),
  FOREIGN KEY(round_id,x,y) REFERENCES round_cells(round_id,x,y)
);

CREATE TABLE round_events (
  room_id TEXT NOT NULL REFERENCES rooms(id),
  revision INTEGER NOT NULL,
  actor_id TEXT,
  event_type TEXT NOT NULL,
  action_json TEXT NOT NULL CHECK(json_valid(action_json)),
  state_json TEXT NOT NULL CHECK(json_valid(state_json)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(room_id,revision)
);
CREATE TRIGGER reject_stale_event BEFORE INSERT ON round_events
WHEN NEW.revision != (SELECT revision FROM rooms WHERE id=NEW.room_id)
BEGIN
  SELECT RAISE(ABORT,'stale_revision');
END;

CREATE TABLE command_receipts (
  room_id TEXT NOT NULL REFERENCES rooms(id),
  command_id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES players(id),
  fingerprint TEXT NOT NULL,
  revision INTEGER NOT NULL,
  state_json TEXT NOT NULL CHECK(json_valid(state_json)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(room_id,command_id)
);

CREATE TABLE turns (
  room_id TEXT NOT NULL REFERENCES rooms(id),
  revision INTEGER NOT NULL,
  actor_id TEXT,
  turn_number INTEGER NOT NULL,
  action_json TEXT NOT NULL CHECK(json_valid(action_json)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(room_id,revision)
);
CREATE TABLE challenges (
  room_id TEXT NOT NULL REFERENCES rooms(id),
  revision INTEGER NOT NULL,
  challenger_id TEXT NOT NULL,
  defender_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(room_id,revision)
);
CREATE TABLE proof_attempts (
  room_id TEXT NOT NULL REFERENCES rooms(id),
  revision INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  submitted INTEGER NOT NULL CHECK(submitted IN (0,1)),
  proof_json TEXT NOT NULL CHECK(json_valid(proof_json)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(room_id,revision)
);

CREATE TABLE websocket_tickets (
  ticket_hash TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id),
  player_id TEXT NOT NULL REFERENCES players(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX websocket_tickets_expiry ON websocket_tickets(expires_at);
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX rate_limits_expiry ON rate_limits(expires_at);

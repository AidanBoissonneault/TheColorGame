ALTER TABLE sessions ADD COLUMN role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('player', 'viewer'));
ALTER TABLE websocket_tickets ADD COLUMN role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('player', 'viewer'));

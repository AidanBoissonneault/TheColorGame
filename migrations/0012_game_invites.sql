ALTER TABLE friendships ADD COLUMN invite_room TEXT REFERENCES rooms(id) ON DELETE SET NULL;
ALTER TABLE friendships ADD COLUMN invited_by TEXT;
ALTER TABLE friendships ADD COLUMN invited_at INTEGER;
CREATE INDEX friendship_invite_room ON friendships(invite_room);

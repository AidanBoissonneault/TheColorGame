CREATE TABLE presence (
  user_id TEXT PRIMARY KEY REFERENCES profiles(userId) ON DELETE CASCADE,
  last_seen INTEGER NOT NULL,
  room_code TEXT,
  room_seen INTEGER
);

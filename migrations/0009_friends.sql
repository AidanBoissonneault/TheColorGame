CREATE TABLE friendships (
  sender TEXT NOT NULL REFERENCES profiles(userId) ON DELETE CASCADE,
  recipient TEXT NOT NULL REFERENCES profiles(userId) ON DELETE CASCADE,
  accepted INTEGER NOT NULL DEFAULT 0 CHECK (accepted IN (0,1)),
  CHECK (sender <> recipient),
  PRIMARY KEY (sender, recipient)
);
CREATE UNIQUE INDEX friendship_pair ON friendships(min(sender,recipient), max(sender,recipient));
CREATE INDEX friendship_recipient ON friendships(recipient);
CREATE INDEX player_rooms ON room_players(player_id);

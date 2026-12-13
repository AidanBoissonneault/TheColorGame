CREATE TABLE game_stats (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL,
  played INTEGER NOT NULL,
  wins INTEGER NOT NULL,
  PRIMARY KEY (user_id, game_id)
);

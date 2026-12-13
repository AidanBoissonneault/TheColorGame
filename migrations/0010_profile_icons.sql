CREATE TABLE profile_icons (
  user_id TEXT PRIMARY KEY REFERENCES profiles(userId) ON DELETE CASCADE,
  icon TEXT NOT NULL
);

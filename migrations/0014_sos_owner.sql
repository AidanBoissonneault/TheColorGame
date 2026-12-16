CREATE TABLE sos_owner (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 user_id TEXT NOT NULL UNIQUE REFERENCES profiles(userId) ON DELETE CASCADE
);

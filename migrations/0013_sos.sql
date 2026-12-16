CREATE TABLE sos_handoffs (
 digest TEXT PRIMARY KEY, challenge TEXT NOT NULL, session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
 expires INTEGER NOT NULL
);
CREATE INDEX sos_expiry ON sos_handoffs(expires);

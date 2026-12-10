CREATE INDEX rooms_expiry ON rooms(expires_at,id);
CREATE INDEX sessions_expiry ON sessions(expires_at);

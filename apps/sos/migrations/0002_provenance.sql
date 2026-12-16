ALTER TABLE imports ADD COLUMN job TEXT REFERENCES jobs(id);
ALTER TABLE imports ADD COLUMN replaces TEXT REFERENCES imports(id);
ALTER TABLE units ADD COLUMN original_key TEXT;
UPDATE units SET original_key=canonical;
CREATE TABLE moderation(id TEXT PRIMARY KEY, moderator TEXT, unit TEXT REFERENCES units, action TEXT, stamp INTEGER);
CREATE INDEX source_items ON units(source);
CREATE INDEX class_sources ON imports(course,status);
CREATE INDEX attempt_lookup ON events(owner,attempt);

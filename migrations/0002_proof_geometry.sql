CREATE TABLE proof_paths (
  room_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  color TEXT NOT NULL CHECK(length(color)=1 AND color BETWEEN 'A' AND 'Z'),
  PRIMARY KEY(room_id,revision,color),
  FOREIGN KEY(room_id,revision) REFERENCES proof_attempts(room_id,revision)
);

CREATE TABLE proof_path_cells (
  room_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  color TEXT NOT NULL,
  step INTEGER NOT NULL CHECK(step >= 0),
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  PRIMARY KEY(room_id,revision,color,step),
  FOREIGN KEY(room_id,revision,color) REFERENCES proof_paths(room_id,revision,color)
);

CREATE TABLE proof_partners (
  room_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  color TEXT NOT NULL,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  PRIMARY KEY(room_id,revision,color),
  FOREIGN KEY(room_id,revision) REFERENCES proof_attempts(room_id,revision)
);

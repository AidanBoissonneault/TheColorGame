CREATE TABLE round_pieces_new (
  round_id TEXT NOT NULL REFERENCES rounds(id),
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  color TEXT NOT NULL,
  PRIMARY KEY(round_id,x,y),
  FOREIGN KEY(round_id,x,y) REFERENCES round_cells(round_id,x,y)
);
INSERT INTO round_pieces_new SELECT * FROM round_pieces;
DROP TABLE round_pieces;
ALTER TABLE round_pieces_new RENAME TO round_pieces;

CREATE TABLE proof_paths_new (
  room_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  color TEXT NOT NULL,
  PRIMARY KEY(room_id,revision,color),
  FOREIGN KEY(room_id,revision) REFERENCES proof_attempts(room_id,revision)
);
INSERT INTO proof_paths_new SELECT * FROM proof_paths;
CREATE TABLE proof_path_cells_new (
  room_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  color TEXT NOT NULL,
  step INTEGER NOT NULL CHECK(step >= 0),
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  PRIMARY KEY(room_id,revision,color,step),
  FOREIGN KEY(room_id,revision,color) REFERENCES proof_paths_new(room_id,revision,color)
);
INSERT INTO proof_path_cells_new SELECT * FROM proof_path_cells;
DROP TABLE proof_path_cells;
DROP TABLE proof_paths;
ALTER TABLE proof_paths_new RENAME TO proof_paths;
ALTER TABLE proof_path_cells_new RENAME TO proof_path_cells;

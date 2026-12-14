export interface Cell {
  x: number;
  y: number;
}
export interface Piece extends Cell {
  color: string;
}
export interface Arena {
  name: string;
  width: number;
  height: number;
  cells: Cell[];
  pieces: Piece[];
}
export interface ProofPath {
  color: string;
  cells: Cell[];
}
export interface Proof {
  partners: Piece[];
  paths: ProofPath[];
}

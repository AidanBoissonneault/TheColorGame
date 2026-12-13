import { createSquareArena, type Piece } from "@color-link/shared";

export const arena = createSquareArena(6);
// One opening move followed by three two-piece turns.
export const turns: Piece[][] = [
  [{ x: 0, y: 1, color: "A" }],
  [{ x: 5, y: 1, color: "A" }, { x: 0, y: 3, color: "B" }],
  [{ x: 5, y: 3, color: "B" }, { x: 0, y: 5, color: "C" }],
  [{ x: 5, y: 5, color: "C" }, { x: 3, y: 0, color: "D" }],
];
export const pieces = turns.flat();

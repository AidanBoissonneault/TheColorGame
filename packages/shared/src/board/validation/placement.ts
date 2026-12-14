import { ensure } from "../../errors";
import { cellKey } from "../geometry";
import { COLOR_ID_SET } from "../../visuals/palette";
import type { Arena, Piece } from "../types";

export function validatePieceLayout(arena: Arena, pieces: Piece[]): void {
  const playable = new Set(arena.cells.map(cellKey));
  const occupied = new Set<string>();
  const counts = new Map<string, number>();
  for (const piece of pieces) {
    ensure(
      COLOR_ID_SET.has(piece.color),
      "INVALID_COLOR",
      "Choose a predefined color A–Z.",
    );
    const key = cellKey(piece);
    ensure(
      Number.isInteger(piece.x) &&
        Number.isInteger(piece.y) &&
        piece.x >= 0 &&
        piece.y >= 0 &&
        piece.x < arena.width &&
        piece.y < arena.height &&
        playable.has(key),
      "OFF_MAP",
      "Every node must be placed on a playable board cell.",
    );
    ensure(
      !occupied.has(key),
      "OCCUPIED",
      "Only one node can occupy a board cell.",
    );
    occupied.add(key);
    const count = (counts.get(piece.color) ?? 0) + 1;
    ensure(
      count <= 2,
      "COLOR_EXHAUSTED",
      `Both ${piece.color} nodes are already on the board.`,
    );
    counts.set(piece.color, count);
  }
}

export function validatePlacement(
  arena: Arena,
  pieces: Piece[],
  placements: Piece[],
  requiredCount: number,
): void {
  ensure(
    placements.length === requiredCount,
    "PLACEMENT_COUNT",
    `Place exactly ${requiredCount} node${requiredCount === 1 ? "" : "s"}.`,
  );
  ensure(
    new Set(placements.map((piece) => piece.color)).size === placements.length,
    "DISTINCT_COLORS",
    "The two nodes placed in a turn must use different colors.",
  );
  validatePieceLayout(arena, [...pieces, ...placements]);
}

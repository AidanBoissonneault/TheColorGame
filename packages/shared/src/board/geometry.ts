import { MAX_BOARD_SIZE } from "./constants";
import { ensure } from "../errors";
import type { Arena, Cell } from "./types";

export const cellKey = (cell: Cell): string => `${cell.x},${cell.y}`;
export const sameCell = (a: Cell, b: Cell): boolean =>
  a.x === b.x && a.y === b.y;
export function isCellOnBoard(arena: Arena, cell: Cell): boolean {
  return (
    Number.isInteger(cell.x) &&
    Number.isInteger(cell.y) &&
    cell.x >= 0 &&
    cell.y >= 0 &&
    cell.x < arena.width &&
    cell.y < arena.height &&
    arena.cells.some((candidate) => sameCell(candidate, cell))
  );
}
export function createSquareArena(
  size: number,
  name = `${size} × ${size} square`,
): Arena {
  ensure(
    Number.isInteger(size) && size > 0 && size <= MAX_BOARD_SIZE,
    "INVALID_BOARD",
    "Board size must be an integer from 1 to 64.",
  );
  return {
    name,
    width: size,
    height: size,
    cells: Array.from({ length: size * size }, (_, index) => ({
      x: index % size,
      y: Math.floor(index / size),
    })),
    pieces: [],
  };
}

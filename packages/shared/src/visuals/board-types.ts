import type { Arena, Cell, Piece } from "../board";

export interface BoardProps {
  arena: Arena;
  thumbnail?: boolean;
  pieces?: Piece[];
  selected?: Cell[];
  paths?: { color: string; cells: Cell[] }[];
  interactive?: boolean;
  showInactive?: boolean;
  gestures?: boolean;
  allowInactiveGestures?: boolean;
  tokenDrops?: boolean;
  maxCellSize?: number;
}

export type BoardEvents = {
  cell: [cell: Cell];
  "stroke-start": [cell: Cell];
  "stroke-move": [cell: Cell];
  "stroke-end": [cell: Cell | null];
  "stroke-cancel": [];
  "token-drop": [drop: { color: string; cell: Cell | null }];
};

import { ensure } from '../errors';
import { cellKey } from '../geometry';
import { COLOR_IDS } from '../palette';
import { arenaSchema } from '../schemas';
import type { Arena } from '../types';
import { validatePieceLayout } from './placement';

export function validateArena(arena: Arena, playerCount: number): void {
  const result = arenaSchema.safeParse(arena);
  ensure(result.success, 'INVALID_ARENA', result.success ? '' : (result.error.issues[0]?.message ?? 'Invalid arena.'));
  ensure(Number.isInteger(playerCount) && playerCount >= 2 && playerCount <= 8, 'PLAYER_COUNT', 'A game needs 2–8 players.');
  ensure(new Set(arena.cells.map(cellKey)).size === arena.cells.length, 'DUPLICATE_CELL', 'An arena cannot contain duplicate playable cells.');
  ensure(arena.cells.every((cell) => cell.x < arena.width && cell.y < arena.height), 'OFF_MAP', 'Playable cells must fit inside the arena dimensions.');
  validatePieceLayout(arena, arena.pieces);
  const required = 2 * playerCount - 1;
  ensure(arena.cells.length - arena.pieces.length >= required, 'BOARD_CAPACITY', `Leave at least ${required} empty cells so every player can take one turn.`);
  const remaining = COLOR_IDS.map((color) => 2 - arena.pieces.filter((piece) => piece.color === color).length);
  ensure(remaining.reduce((sum, count) => sum + count, 0) >= required, 'INVENTORY_CAPACITY', 'Leave enough unused nodes for every player to take one turn.');
  // Prefer the most abundant colors so scarce colors remain available for later pairs.
  // With at most two pieces per color, this constructs a valid opening cycle without
  // backtracking. Work is bounded by 8 turns over the fixed 26-color palette.
  for (let turn = 0; turn < playerCount; turn++) {
    remaining.sort((a, b) => b - a);
    const count = turn === 0 ? 1 : 2;
    ensure(remaining[count - 1]! > 0, 'INVENTORY_CAPACITY', 'The available colors cannot support one turn per player.');
    for (let index = 0; index < count; index++) remaining[index]!--;
  }
}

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
  // Check an actual opening-cycle allocation. Counts alone do not guarantee distinct-color turns.
  const canAllocate = (turn: number): boolean => {
    if (turn === playerCount) return true;
    if (turn === 0) {
      for (let i = 0; i < remaining.length; i++) {
        if (!remaining[i]) continue;
        remaining[i]!--;
        const works = canAllocate(turn + 1);
        remaining[i]!++;
        if (works) return true;
      }
      return false;
    }
    for (let i = 0; i < remaining.length; i++) {
      if (!remaining[i]) continue;
      for (let j = i + 1; j < remaining.length; j++) {
        if (!remaining[j]) continue;
        remaining[i]!--;
        remaining[j]!--;
        const works = canAllocate(turn + 1);
        remaining[i]!++;
        remaining[j]!++;
        if (works) return true;
      }
    }
    return false;
  };
  ensure(canAllocate(0), 'INVENTORY_CAPACITY', 'The available colors cannot support one turn per player.');
}

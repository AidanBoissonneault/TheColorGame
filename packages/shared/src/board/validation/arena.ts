import { MAX_NEW_ARENA_SIZE, MIN_PATH_CELLS } from "../constants";
import { ensure } from "../../errors";
import { cellKey } from "../geometry";
import { COLOR_IDS } from "../../visuals/palette";
import { arenaSchema } from "../schemas";
import type { Arena } from "../types";
import { validatePieceLayout } from "./placement";

export function validateArena(arena: Arena, playerCount: number): void {
  const result = arenaSchema.safeParse(arena);
  ensure(
    result.success,
    "INVALID_ARENA",
    result.success ? "" : (result.error.issues[0]?.message ?? "Invalid arena."),
  );
  ensure(
    Number.isInteger(playerCount) && playerCount >= 2 && playerCount <= 8,
    "PLAYER_COUNT",
    "A game needs 2–8 players.",
  );
  ensure(
    new Set(arena.cells.map(cellKey)).size === arena.cells.length,
    "DUPLICATE_CELL",
    "An arena cannot contain duplicate playable cells.",
  );
  ensure(
    arena.cells.every((cell) => cell.x < arena.width && cell.y < arena.height),
    "OFF_MAP",
    "Playable cells must fit inside the arena dimensions.",
  );
  validatePieceLayout(arena, arena.pieces);
  const required = 2 * playerCount - 1;
  ensure(
    arena.cells.length - arena.pieces.length >= required,
    "BOARD_CAPACITY",
    `Leave at least ${required} empty cells so every player can take one turn.`,
  );
  const counts = new Map<string, number>();
  for (const piece of arena.pieces) counts.set(piece.color, (counts.get(piece.color) ?? 0) + 1);
  const remaining = COLOR_IDS.map((color) => 2 - (counts.get(color) ?? 0));
  ensure(
    remaining.reduce((sum, count) => sum + count, 0) >= required,
    "INVENTORY_CAPACITY",
    "Leave enough unused nodes for every player to take one turn.",
  );
  // Prefer the most abundant colors so scarce colors remain available for later pairs.
  // With at most two pieces per color, this constructs a valid opening cycle without
  // backtracking. Work is bounded by 8 turns over the token inventory.
  for (let turn = 0; turn < playerCount; turn++) {
    remaining.sort((a, b) => b - a);
    const count = turn === 0 ? 1 : 2;
    ensure(
      remaining[count - 1]! > 0,
      "INVENTORY_CAPACITY",
      "The available colors cannot support one turn per player.",
    );
    for (let index = 0; index < count; index++) remaining[index]!--;
  }
}

/** Validate a new shape-only submission, including any room size range. */
export function validateArenaSubmission(
  arena: Arena,
  playerCount: number,
  range?: { min: number; max: number },
): void {
  validateArena(arena, playerCount);
  ensure(
    arena.width <= MAX_NEW_ARENA_SIZE && arena.height <= MAX_NEW_ARENA_SIZE,
    "ARENA_TOO_LARGE",
    `New arenas must be no larger than ${MAX_NEW_ARENA_SIZE} × ${MAX_NEW_ARENA_SIZE}.`,
  );
  if (range) ensure(
    arena.width >= range.min && arena.height >= range.min && arena.width <= range.max && arena.height <= range.max,
    "ARENA_SIZE_RANGE",
    `Arena dimensions must be between ${range.min} and ${range.max}.`,
  );
  ensure(
    arena.pieces.length === 0,
    "STARTING_PIECES",
    "New arena submissions contain playable shape only; remove all starting nodes.",
  );

  const cells = new Set(arena.cells.map(cellKey));
  const components: string[][] = [];
  while (cells.size > 0) {
    const first = cells.values().next().value as string;
    const component = [first];
    const pending = [first];
    cells.delete(first);
    while (pending.length > 0) {
      const key = pending.pop()!;
      const [x, y] = key.split(",").map(Number) as [number, number];
      for (const neighbor of [
        `${x + 1},${y}`,
        `${x - 1},${y}`,
        `${x},${y + 1}`,
        `${x},${y - 1}`,
      ]) {
        if (!cells.delete(neighbor)) continue;
        component.push(neighbor);
        pending.push(neighbor);
      }
    }
    components.push(component);
  }

  const required = 2 * playerCount - 1;
  for (const [index, component] of components.entries()) {
    ensure(
      component.length >= required,
      "COMPONENT_CAPACITY",
      `Connected region ${index + 1} needs at least ${required} playable cells for the opening cycle.`,
    );
    ensure(
      hasSimplePath(component, MIN_PATH_CELLS),
      "COMPONENT_PATH",
      `Connected region ${index + 1} must contain a simple path of at least ${MIN_PATH_CELLS} cells.`,
    );
  }
}

function hasSimplePath(component: string[], minimumLength: number): boolean {
  const cells = new Set(component);
  const neighbors = (key: string): string[] => {
    const [x, y] = key.split(",").map(Number) as [number, number];
    return [
      `${x + 1},${y}`,
      `${x - 1},${y}`,
      `${x},${y + 1}`,
      `${x},${y - 1}`,
    ].filter((next) => cells.has(next));
  };
  const adjacency = new Map(component.map((key) => [key, neighbors(key)]));
  const search = (key: string, visited: Set<string>): boolean => {
    if (visited.size >= minimumLength) return true;
    for (const next of adjacency.get(key) ?? []) {
      if (visited.has(next)) continue;
      visited.add(next);
      if (search(next, visited)) return true;
      visited.delete(next);
    }
    return false;
  };
  return component.some((start) => search(start, new Set([start])));
}

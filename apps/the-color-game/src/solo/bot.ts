import type { Proof } from "../proof";
import { COLOR_IDS } from "@byaidan/sdk/visuals";
import {
  neighbors,
  MIN_PATH_CELLS,
  createSquareArena,
  type Arena,
  type Cell,
  type Piece,
} from "@byaidan/sdk/board";
import { type GameAction, type RoomState } from "../room";

import { router } from "./router";

export const bots = [
  {
    name: "Fizz",
    level: "Easy",
    style: "Mixes up safe moves.",
    accent: "#62edba",
  },
  {
    name: "Orbit",
    level: "Medium",
    style: "Pairs loose ends along the edges.",
    accent: "#52ccff",
  },
  {
    name: "Bolt",
    level: "Hard",
    style: "Controls the center and checks escape routes.",
    accent: "#ffd360",
  },
  {
    name: "Echo",
    level: "Expert",
    style: "Learns where you play and cuts you off.",
    accent: "#ff93d6",
  },
] as const;
export type Bot = (typeof bots)[number];

function shape(
  size: number,
  name: string,
  keep: (x: number, y: number) => boolean,
) {
  const arena = createSquareArena(size, name);
  arena.cells = arena.cells.filter(({ x, y }) => keep(x, y));
  return arena;
}
// A pointed end can touch only a corner on a triangular grid.
export function tilePreset(arena: Arena, tile: Arena["tile"]) {
  if (tile !== "triangle") return arena;
  const cells = arena.cells.filter((c) =>
    neighbors(c, tile).some((n) =>
      arena.cells.some((p) => p.x === n.x && p.y === n.y),
    ),
  );
  return { ...arena, cells };
}
export const presets = [
  shape(7, "Plus One", (x, y) => Math.abs(x - 3) < 2 || Math.abs(y - 3) < 2),
  shape(
    8,
    "The Loop",
    (x, y) => Math.abs(x - 3.5) > 1 || Math.abs(y - 3.5) > 1,
  ),
  shape(9, "Diamond", (x, y) => Math.abs(x - 4) + Math.abs(y - 4) <= 4),
  shape(
    10,
    "Twin Peaks",
    (x, y) => y >= 4 || Math.min(Math.abs(x - 2), Math.abs(x - 7)) <= y,
  ),
];
export const pick = <T>(items: readonly T[]) =>
  items[Math.floor(Math.random() * items.length)]!;
const distance = (a: Cell, b: Cell) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function findProof(arena: Arena, pieces: Piece[], budget: number) {
  return router(arena)(pieces, budget) ?? null;
}
export function priority(bot: Bot, cell: Cell, arena: Arena, history: Piece[]) {
  const center = { x: (arena.width - 1) / 2, y: (arena.height - 1) / 2 };
  if (bot.name === "Orbit") return distance(cell, center);
  if (bot.name === "Fizz") return 0;
  if (bot.name === "Echo" && history.length) {
    // Recent placements carry more weight than the opening.
    return history
      .slice(-8)
      .reduce((score, p, i) => score + (i + 1) / (1 + distance(cell, p)), 0);
  }
  return -distance(cell, center);
}

export function decide(
  state: RoomState,
  bot: Bot,
  history: Piece[],
  remember?: (proof: Proof) => void,
): GameAction {
  const arena = state.arena!;
  const pieces = state.pieces;
  const solve = router(arena);
  const proof = solve(pieces, 150000);
  if (state.phase === "proof")
    return proof ? { type: "submit_proof", proof } : { type: "forfeit" };
  if (proof === null && state.previousPlayerId) return { type: "challenge" };

  const free = arena.cells.filter((c) => !pieces.some((p) => !distance(c, p)));
  const singles = pieces.filter(
    (p) => !pieces.some((q) => q !== p && q.color === p.color),
  );
  const fresh = COLOR_IDS.filter(
    (color) => !pieces.some((p) => p.color === color),
  );
  const opening = state.turnNumber === 0;
  const level = bots.findIndex((b) => b.name === bot.name);
  const preference = (c: Cell) => priority(bot, c, arena, history);
  free.sort((a, b) => preference(b) - preference(a));
  if (!level) {
    for (let i = free.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [free[i], free[j]] = [free[j], free[i]];
    }
  }
  const place = (move: Piece[], defense: Proof): GameAction => {
    remember?.(defense);
    return { type: "place", pieces: move };
  };
  // With one unmatched node, any defensible reply needs room for another
  // complete path. Search for that path jointly with all existing colors.
  const single = singles[0];
  const newColor = fresh[0];
  const attempts = [8, 32, 100, 400][level];
  let best: { move: Piece[]; defense: Proof; score: number } | undefined;
  let work = 0;
  function consider(move: Piece[], defense: Proof) {
    const after = [...pieces, ...move];
    const next = fresh.find((color) => !move.some((p) => p.color === color));
    const reply =
      defense.partners.length > 1
        ? undefined
        : !next ||
            (defense.paths.length + 1) * MIN_PATH_CELLS > arena.cells.length
          ? null
          : level >= 2
            ? solve(after, level === 3 ? 1500 : 300, next)
            : undefined;
    const pressure = move.reduce((total, cell) => {
      const origin = singles.find((p) => p.color === cell.color);
      return (
        total +
        (origin ? Math.max(0, distance(origin, cell) + 1 - MIN_PATH_CELLS) : 0)
      );
    }, 0);
    const score =
      reply === null
        ? Infinity
        : pressure * 10 + move.reduce((sum, c) => sum + preference(c), 0);
    if (!best || score > best.score) best = { move, defense, score };
    return score === Infinity || !level;
  }

  if (!opening && singles.length >= 2) {
    // Promoting two partners from a proof is always safe. Strong bots also
    // try different pairings and endpoints to cut off the next color.
    if (proof) {
      const partners = [...proof.partners].sort(
        (a, b) => preference(b) - preference(a),
      );
      const move = partners.slice(0, 2);
      const defense = { ...proof, partners: partners.slice(2) };
      if (level < 2 || consider(move, defense)) return place(move, defense);
    }
    const targets = singles.map((p) =>
      [...free].sort((a, b) => distance(b, p) - distance(a, p)),
    );
    searchPairs: for (let offset = 0; offset < free.length; offset++) {
      for (let i = 0; i < free.length; i++) {
        for (let a = 0; a < singles.length; a++) {
          for (let b = a + 1; b < singles.length; b++) {
            const x = targets[a][i],
              y = targets[b][(i + offset) % free.length];
            if (x === y) continue;
            if (++work > attempts) break searchPairs;
            const move = [
              { ...x, color: singles[a].color },
              { ...y, color: singles[b].color },
            ];
            const defense = solve([...pieces, ...move], 1800);
            if (defense && consider(move, defense)) break searchPairs;
          }
        }
      }
    }
    if (best) return place(best.move, best.defense);
  } else if (newColor && (opening || single)) {
    const targets = opening
      ? [free[0]]
      : [...free].sort((a, b) => distance(b, single) - distance(a, single));
    // Vary both endpoints before revisiting the same target.
    search: for (let offset = 0; offset < free.length; offset++) {
      for (let i = 0; i < targets.length; i++) {
        const start = free[(i + offset) % free.length];
        if (!opening && start === targets[i]) continue;
        if (++work > attempts) break search;
        const move = [{ ...start, color: newColor }];
        if (!opening) move.unshift({ ...targets[i], color: single.color });
        const defense = solve([...pieces, ...move], level === 3 ? 1800 : 600);
        if (defense && consider(move, defense)) break search;
      }
    }
    if (best) return place(best.move, best.defense);

    // Search all starts and partner choices together if sampling missed them.
    const extension = solve(pieces, 200000, newColor);
    if (extension) {
      const start = extension.paths.at(-1)!.cells[0];
      const move = [{ ...start, color: newColor }];
      if (!opening)
        move.unshift(extension.partners.find((p) => p.color === single.color)!);
      return place(move, {
        ...extension,
        partners: extension.partners.filter((p) => p.color === newColor),
      });
    }
  }
  // No known safe continuation. A solvable position cannot be challenged.
  const colors = [...singles.map((p) => p.color), ...fresh];
  const count = opening ? 1 : 2;
  if (free.length < count || colors.length < count) return { type: "forfeit" };
  return {
    type: "place",
    pieces: free.slice(0, count).map((c, i) => ({ ...c, color: colors[i] })),
  };
}

import { COLOR_IDS } from "@byaidan/sdk/visuals";
import { MIN_PATH_CELLS, createSquareArena, type Arena, type Cell, type Piece, type Proof } from "@byaidan/sdk/board";
import { type GameAction, type RoomState } from "@byaidan/sdk/room";

export const bots = [
  {
    name: "Fizz",
    level: "Easy",
    style: "Scatters colors and takes chances.",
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

// Route fixed pairs first. Singletons need only a six-cell path to a free partner.
// Bound the whole search, including backtracking across different colors.
export function findProof(
  arena: Arena,
  pieces: Piece[],
  budget: number,
): Proof | null {
  const cells = arena.cells;
  const index = (p: Cell) => p.y * arena.width + p.x;
  const grid = new Map(cells.map((c) => [index(c), c]));
  const used = new Set(pieces.map(index));
  const starts = Array.from(new Set(pieces.map((p) => p.color)), (color) => {
    const [start, end] = pieces.filter((p) => p.color === color);
    return { start: start!, end, color };
  }).sort((a, b) => Number(!!b.end) - Number(!!a.end));
  if (starts.length * MIN_PATH_CELLS > cells.length) return null;
  const proof: Proof = { partners: [], paths: [] };
  function route(i: number): boolean {
    const pair = starts[i];
    if (!pair) return true;
    const { start, end, color } = pair;
    const path: Cell[] = [grid.get(index(start))!];
    function visit(at: Cell): boolean {
      if (--budget < 0) return false;
      if (end ? index(at) === index(end) : path.length === MIN_PATH_CELLS) {
        if (path.length < MIN_PATH_CELLS) return false;
        proof.paths.push({ color, cells: path });
        if (!end) proof.partners.push({ ...at, color });
        if (route(i + 1)) return true;
        if (!end) proof.partners.pop();
        proof.paths.pop();
        return false;
      }
      const key = index(at);
      const next = [key + 1, key - 1, key + arena.width, key - arena.width]
        .map((k) => grid.get(k))
        .filter((c): c is Cell => !!c && distance(c, at) === 1);
      if (end) next.sort((a, b) => distance(a, end) - distance(b, end));
      for (const cell of next) {
        if (budget <= 0) break;
        const k = index(cell),
          target = end && k === index(end);
        if (used.has(k) && !target) continue;
        used.add(k);
        path.push(cell);
        if (visit(cell)) return true;
        path.pop();
        if (!target) used.delete(k);
      }
      return false;
    }
    return visit(start);
  }
  return route(0) ? proof : null;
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
): GameAction {
  const arena = state.arena!;
  const pieces = state.pieces;
  const strong = bot.name === "Bolt" || bot.name === "Echo";
  const budget =
    bot.name === "Echo"
      ? 40000
      : strong
        ? 16000
        : bot.name === "Orbit"
          ? 4000
          : 600;
  const proof = findProof(arena, pieces, budget);
  if (state.phase === "proof")
    return proof ? { type: "submit_proof", proof } : { type: "forfeit" };
  const free = arena.cells.filter(
    (c) => !pieces.some((p) => distance(p, c) === 0),
  );
  const count = state.turnNumber === 0 ? 1 : 2;
  const available = COLOR_IDS.filter(
    (color) => pieces.filter((p) => p.color === color).length < 2,
  );
  if (
    free.length < count ||
    available.length < count ||
    (!proof && (bot.name !== "Fizz" || Math.random() < 0.45))
  )
    return { type: "challenge" };
  const ranked = free
    .map((cell) => ({
      cell,
      score: priority(bot, cell, arena, history) + Math.random(),
    }))
    .sort((a, b) => b.score - a.score);
  let fallback: Piece[] = [];
  for (let attempt = 0; attempt < (strong ? 12 : 1); attempt++) {
    const colors = [...available];
    const options = [...ranked];
    const move: Piece[] = [];
    for (let i = 0; i < count; i++) {
      const singles = colors.filter((color) =>
        pieces.some((p) => p.color === color),
      );
      const color = pick(
        bot.name !== "Fizz" && singles.length ? singles : colors,
      );
      colors.splice(colors.indexOf(color), 1);
      const partner = proof?.partners.find((p) => p.color === color);
      const match = partner
        ? options.findIndex((o) => distance(o.cell, partner) === 0)
        : -1;
      const position =
        strong && attempt % 2 === 1 && match >= 0
          ? match
          : Math.floor(Math.random() * Math.min(options.length, 1 + attempt));
      const { cell } = options.splice(position, 1)[0]!;
      move.push({ ...cell, color });
    }
    if (!attempt) fallback = move;
    if (
      !strong ||
      findProof(arena, [...pieces, ...move], Math.floor(budget / 8))
    )
      return { type: "place", pieces: move };
  }
  return { type: "place", pieces: fallback };
}

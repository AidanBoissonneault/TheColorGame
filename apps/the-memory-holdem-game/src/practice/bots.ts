import { canRaise, localRandom, type Table, type Action } from "../game/engine";
import { best, rank, suit } from "../game/rank";
export const levels = ["Easy", "Medium", "Hard"];
// Remember a subset of the grid. No bot reads the board before it is dealt.
export function remember(grid: number[], level: number): number[] {
  const positions = grid.map((_, i) => i);
  return Array.from(
    { length: [3, 8, 15][level] },
    () => positions.splice(localRandom(positions.length), 1)[0],
  );
}
export function choose(
  grid: number[],
  seen: number[],
  board: number[],
): [number, number] {
  let pick: [number, number] = [0, 1],
    high = -1;
  for (const i of seen)
    for (const j of seen)
      if (i < j) {
        const a = grid[i],
          b = grid[j];
        const score =
          board.length >= 3
            ? best([a, b, ...board])
            : rank(a) +
              rank(b) +
              (rank(a) === rank(b) ? 18 : 0) +
              (suit(a) === suit(b) ? 3 : 0);
        if (score > high) {
          high = score;
          pick = [i, j];
        }
      }
  return pick;
}
export function decide(t: Table, level: number, seen: number[]): Action {
  const s = t.seats[t.actor];
  const board = t.board.slice(0, t.visible);
  const [a, b] = choose(s.grid, seen, board).map((i) => s.grid[i]);
  const strength = t.visible
    ? Math.floor(best([a, b, ...board]) / 15 ** 5)
    : rank(a) === rank(b)
      ? 2
      : rank(a) + rank(b) > 21
        ? 1
        : 0;
  const cost = t.price - s.bet;
  const pressure = cost / Math.max(t.config.blind, s.stack);
  const confidence =
    level === 0
      ? Math.random()
      : Math.min(0.94, 0.12 + strength * 0.28 + Math.random() * 0.28);
  if (cost > 0 && pressure > confidence && Math.random() > 0.16)
    return { type: "fold" };
  if (canRaise(t, s) && Math.random() < confidence * 0.33)
    return {
      type: "raise",
      to: Math.min(s.stack + s.bet, t.price + t.increment),
    };
  return { type: "call" };
}

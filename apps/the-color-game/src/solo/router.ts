import type { Proof } from "../proof";
import {
  MIN_PATH_CELLS as min,
  neighbors,
  type Arena,
  type Cell,
  type Piece,
} from "@byaidan/sdk/board";

// null means exhaustive failure. undefined means the search was interrupted.
export function router(arena: Arena) {
  const cells = arena.cells;
  const key = (p: Cell) => p.y * arena.width + p.x;
  const ids = new Map(cells.map((c, i) => [key(c), i]));
  const id = (p: Cell) => ids.get(key(p))!;
  const edges = cells.map((c) =>
    neighbors(c, arena.tile)
      .filter((n) => n.x >= 0 && n.x < arena.width && ids.has(key(n)))
      .map(id),
  );

  function solve(
    pieces: Piece[],
    limit: number,
    extra?: string,
  ): Proof | null | undefined {
    const blocked = new Uint8Array(cells.length);
    const groups = new Map<string, number[]>();
    for (const p of pieces) {
      blocked[id(p)] = 1;
      if (!groups.has(p.color)) groups.set(p.color, []);
      groups.get(p.color)!.push(id(p));
    }
    const pairs = Array.from(groups, ([color, ends]) => {
      ends.sort((a, b) => edges[a].length - edges[b].length);
      return { color, start: ends[0], end: ends[1] };
    });
    const required = (pairs.length + Number(!!extra)) * min;
    if (required > cells.length) return null;
    const queue = new Int32Array(cells.length);
    function distances(end: number, start: number) {
      const d = new Int32Array(cells.length).fill(-1);
      d[end] = 0;
      queue[0] = end;
      let tail = 1;
      for (let i = 0; i < tail; i++) {
        const at = queue[i];
        if (at === start) continue;
        for (const n of edges[at]) {
          if (d[n] >= 0 || (blocked[n] && n !== start)) continue;
          d[n] = d[at] + 1;
          queue[tail++] = n;
        }
      }
      return d;
    }
    const proof: Proof = { partners: [], paths: [] };
    const degree = (a: number) => edges[a].filter((n) => !blocked[n]).length;
    // Reject trapped singletons before enumerating unrelated pair detours.
    function canGrow(at: number, length: number): boolean {
      if (length === min) return true;
      for (const n of edges[at]) {
        if (blocked[n]) continue;
        blocked[n] = 1;
        const ok = canGrow(n, length + 1);
        blocked[n] = 0;
        if (ok) return true;
      }
      return false;
    }
    if (pairs.some((p) => p.end === undefined && !canGrow(p.start, 1)))
      return null;
    pairs.sort(
      (a, b) =>
        Number(b.end !== undefined) - Number(a.end !== undefined) ||
        degree(a.start) - degree(b.start),
    );

    function route(i: number, remaining: number): boolean {
      if (i === pairs.length && !extra) return true;
      const pair = pairs[i];
      const end = pair?.end;
      const color = pair?.color ?? extra!;
      let reserve = (pairs.length - i - 1 + Number(!!extra)) * min;
      let d: Int32Array | undefined;
      // Even the shortest independent routes must fit alongside this path.
      for (let j = i; j < pairs.length; j++) {
        const p = pairs[j];
        if (p.end === undefined) break;
        const dist = distances(p.end, p.start);
        if (dist[p.start] < 0) return false;
        if (j === i) d = dist;
        else reserve += Math.max(0, dist[p.start] + 1 - min);
      }
      const path: number[] = [];
      function visit(at: number, max: number): boolean {
        if (--limit < 0) return false;
        if (end === undefined ? path.length === min : at === end) {
          if (path.length < min) return false;
          proof.paths.push({ color, cells: path.map((k) => cells[k]) });
          if (end === undefined) proof.partners.push({ ...cells[at], color });
          if (!pair || route(i + 1, remaining - path.length)) return true;
          if (end === undefined) proof.partners.pop();
          proof.paths.pop();
          return false;
        }
        if (path.length >= max) return false;
        const options = edges[at].filter(
          (n) =>
            (!blocked[n] || n === end) &&
            (!d || (d[n] >= 0 && path.length + 1 + d[n] <= max)),
        );
        if (d) options.sort((a, b) => d![a] - d![b]);
        for (const n of options) {
          // A shortcut that still meets the minimum only frees cells for
          // later colors. The shorter route is explored by the same DFS.
          if (
            d &&
            path.some(
              (prev, k) =>
                k < path.length - 1 &&
                k + 2 + d![n] >= min &&
                edges[prev].includes(n),
            )
          )
            continue;
          blocked[n] = 1;
          path.push(n);
          if (visit(n, max)) return true;
          path.pop();
          if (n !== end) blocked[n] = 0;
          if (limit < 0) break;
        }
        return false;
      }
      // A new color can start anywhere. Its first six cells suffice.
      for (const start of pair ? [pair.start] : ids.values()) {
        if (!pair && blocked[start]) continue;
        blocked[start] = 1;
        path.push(start);
        const max = end === undefined ? min : remaining - reserve;
        if ((!d || d[start] + 1 <= max) && visit(start, max)) return true;
        path.pop();
        if (!pair) blocked[start] = 0;
        if (limit < 0) break;
      }
      return false;
    }
    return route(0, cells.length) ? proof : limit < 0 ? undefined : null;
  }
  return solve;
}

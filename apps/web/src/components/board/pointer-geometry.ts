import type { Cell } from "@color-link/shared";

export type BoardRect = Pick<DOMRect, "left" | "top" | "width" | "height">;

/** Maps viewport coordinates into zero-based logical board coordinates. */
export function cellAtPoint(
  x: number,
  y: number,
  rect: BoardRect,
  columns: number,
  rows: number,
): Cell | null {
  if (
    rect.width <= 0 ||
    rect.height <= 0 ||
    x < rect.left ||
    y < rect.top ||
    x >= rect.left + rect.width ||
    y >= rect.top + rect.height
  )
    return null;
  return {
    x: Math.min(
      columns - 1,
      Math.floor(((x - rect.left) / rect.width) * columns),
    ),
    y: Math.min(rows - 1, Math.floor(((y - rect.top) / rect.height) * rows)),
  };
}

/** Fills a straight sampled segment with neighboring cells and never emits a diagonal step. */
export function orthogonalCellsBetween(from: Cell, to: Cell): Cell[] {
  const cells: Cell[] = [];
  let x = from.x;
  let y = from.y;
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  const sx = Math.sign(to.x - from.x);
  const sy = Math.sign(to.y - from.y);
  let ix = 0;
  let iy = 0;
  while (ix < dx || iy < dy) {
    // Compare the next x/y crossing along the sampled line. On an exact corner,
    // x wins; the following iteration then takes y, avoiding a diagonal jump.
    if (ix < dx && (iy >= dy || (ix + 1) * dy <= (iy + 1) * dx)) {
      x += sx;
      ix++;
    } else {
      y += sy;
      iy++;
    }
    cells.push({ x, y });
  }
  return cells;
}

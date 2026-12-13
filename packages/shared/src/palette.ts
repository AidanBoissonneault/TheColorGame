const colors = [
  "#ff5263",
  "#27d7ef",
  "#ffe24c",
  "#a276ff",
  "#55e991",
  "#ff963e",
  "#ff77c8",
  "#5398ff",
  "#c8f451",
  "#d977ff",
  "#ffce94",
  "#45b8a8",
  "#e38a72",
  "#91c7ff",
  "#b4a252",
  "#ecf2ff",
];
export const basePalette = colors.map((color, index) => ({
  id: String.fromCharCode(65 + index),
  label: String.fromCharCode(65 + index),
  color,
}));
// Shuffle a grid of distinct RGB values with a fixed seed. All clients,
// including spectators and replays, must agree on each token's color.
function extendedColors() {
  const pool: string[] = [];
  for (let rgb = 0; rgb < 4096; rgb++) {
    const r = rgb >> 8, g = (rgb >> 4) & 15, b = rgb & 15;
    const max = Math.max(r, g, b);
    if (max < 9 || max - Math.min(r, g, b) < 5) continue;
    const hex = "#" + rgb.toString(16).padStart(3, "0").replace(/./g, "$&$&");
    if (!colors.includes(hex)) pool.push(hex);
  }
  let seed = 0x43a17;
  for (let i = pool.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 2 ** 32) * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, 2048 - colors.length).map((color, index) => {
    const id = "T" + (index + colors.length + 1);
    return { id, label: id, color };
  });
}

export const PALETTE = [...basePalette, ...extendedColors()];
export const COLOR_IDS = PALETTE.map(({ id }) => id);
export const COLOR_ID_SET: ReadonlySet<string> = new Set(COLOR_IDS);
export function colorHex(id: string): string {
  return PALETTE.find((entry) => entry.id === id)?.color ?? "#ffffff";
}

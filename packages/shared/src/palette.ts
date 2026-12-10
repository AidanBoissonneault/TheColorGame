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
export const PALETTE = colors.map((color, index) => ({
  id: String.fromCharCode(65 + index),
  label: String.fromCharCode(65 + index),
  color,
}));
export const COLOR_IDS = PALETTE.map(({ id }) => id);
export const COLOR_ID_SET: ReadonlySet<string> = new Set(COLOR_IDS);
export function colorHex(id: string): string {
  return PALETTE.find((entry) => entry.id === id)?.color ?? "#ffffff";
}

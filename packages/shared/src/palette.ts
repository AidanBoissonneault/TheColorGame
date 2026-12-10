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
const basePalette = colors.map((color, index) => ({
  id: String.fromCharCode(65 + index),
  label: String.fromCharCode(65 + index),
  color,
}));
export const PALETTE = [
  ...basePalette,
  ...Array.from({ length: 2048 - colors.length }, (_, i) => {
    const n = i + colors.length;
    const hue = (n * 137.508) % 360;
    const saturation = 55 + (n % 4) * 12;
    const lightness = 40 + (Math.floor(n / 4) % 4) * 10;
    const c = (1 - Math.abs(2 * lightness / 100 - 1)) * saturation / 100;
    const x = c * (1 - Math.abs((hue / 60) % 2 - 1));
    const m = lightness / 100 - c / 2;
    const rgb = hue < 60 ? [c,x,0] : hue < 120 ? [x,c,0] : hue < 180 ? [0,c,x] : hue < 240 ? [0,x,c] : hue < 300 ? [x,0,c] : [c,0,x];
    const color = `#${rgb.map(v => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("")}`;
    return { id: `T${n + 1}`, label: `T${n + 1}`, color };
  }),
];
export const COLOR_IDS = PALETTE.map(({ id }) => id);
export const COLOR_ID_SET: ReadonlySet<string> = new Set(COLOR_IDS);
export function colorHex(id: string): string {
  return PALETTE.find((entry) => entry.id === id)?.color ?? "#ffffff";
}

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createAccentSeed,
  createAccentSequence,
  installUiAccents,
} from "./ui-accents";

afterEach(() => vi.unstubAllGlobals());
describe("per-load UI accents", () => {
  it("generates varied light vibrant colors with deterministic seeds", () => {
    const first = createAccentSequence(42);
    const second = createAccentSequence(42);
    const colors = Array.from({ length: 30 }, () => first());
    expect(colors).toEqual(Array.from({ length: 30 }, () => second()));
    expect(new Set(colors.map((color) => color.hue)).size).toBe(30);
    expect(
      colors.every(
        (color) =>
          color.lightness >= 0.67 &&
          color.lightness <= 0.73 &&
          color.chroma >= 0.18 &&
          color.chroma <= 0.22,
      ),
    ).toBe(true);
    expect(createAccentSequence(43)().color).not.toBe(colors[0]!.color);
  });
  it("obtains new seeds without a secure-context UUID", () => {
    let value = 100;
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint32Array) => {
        bytes[0] = value++;
        return bytes;
      },
    });
    expect(createAccentSeed()).toBe(100);
    expect(createAccentSeed()).toBe(101);
  });
  it("decorates current and newly rendered controls while excluding game colors", async () => {
    const root = document.createElement("div");
    root.innerHTML =
      '<button class="button primary">Play</button><button class="palette-piece" style="--piece-color: red"><span class="palette-chip"></span></button><button class="board-cell"><span class="board-piece" style="--piece-color: blue"></span></button>';
    document.body.append(root);
    const dispose = installUiAccents(root, 10);
    const button = root.querySelector<HTMLElement>(".button")!;
    const initial = button.style.getPropertyValue("--ui-accent");
    expect(initial).toContain("oklch");
    expect(
      root.querySelector(".palette-piece")!.hasAttribute("data-ui-accent"),
    ).toBe(false);
    expect(
      root.querySelector(".board-cell")!.hasAttribute("data-ui-accent"),
    ).toBe(false);
    expect(
      root
        .querySelector<HTMLElement>(".board-piece")!
        .style.getPropertyValue("--piece-color"),
    ).toBe("blue");
    const nextButton = document.createElement("button");
    nextButton.className = "button";
    root.append(nextButton);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(nextButton.style.getPropertyValue("--ui-accent")).not.toBe(initial);
    expect(button.style.getPropertyValue("--ui-accent")).toBe(initial);
    dispose();
    root.remove();
  });
});

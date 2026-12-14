import { expect, it } from "vitest";
import { validatePlacement, type Piece } from "@byaidan/sdk/board";
import { arena, turns } from "./color-preview";

it("builds the directory artwork from legal Color Game turns", () => {
  const placed: Piece[] = [];
  for (const turn of turns) {
    expect(() => validatePlacement(arena, placed, turn, placed.length ? 2 : 1)).not.toThrow();
    placed.push(...turn);
  }
});

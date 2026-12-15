import { expect, test } from "vitest";
import { tokens } from "../src/game/tokens";

test("changing denominations preserves every unit, including split pots", () => {
  for (const unit of [100, 1000, 100000]) {
    for (const amount of [0, 1, 19, 101, 333, unit - 1, unit, 8 * unit]) {
      for (const seed of [0, 1, 2, 3, 4, 5, 6]) {
        const stack = tokens(amount, unit, seed);
        expect(stack.reduce((n, chip) => n + chip.value, 0)).toBe(amount);
        for (const chip of stack) {
          expect(tokens(chip.value, chip.value * 8)).toEqual([chip]);
        }
      }
    }
  }
});

test("seat mixes vary but remain stable across renders", () => {
  expect(tokens(1000, 1000, 1)).toEqual(tokens(1000, 1000, 1));
  expect(tokens(1000, 1000, 1)).not.toEqual(tokens(1000, 1000, 2));
});

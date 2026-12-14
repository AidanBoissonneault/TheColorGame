import { expect, test } from "vitest";
import { createSquareArena, validateProofDraft } from "@byaidan/sdk/board";
import { clocks, pauseClock, turnDuration, type ClockState } from "@byaidan/sdk/timer";

test("board proofs need no room", () => {
  const arena = createSquareArena(5);
  expect(() => validateProofDraft(arena, [], { partners: [], paths: [] })).not.toThrow();
});

test("a standalone clock banks time and increments only completed turns", () => {
  const clock: ClockState = {
    currentPlayerId: "a",
    deadline: null,
    timers: clocks.bulletPlus,
  };
  clock.deadline = 1000 + turnDuration(clock);
  pauseClock(clock, 4000, true);
  expect(turnDuration(clock)).toBe(118000);
  clock.deadline = 5000 + turnDuration(clock);
  pauseClock(clock, 6000, false);
  expect(turnDuration(clock)).toBe(117000);
  clock.currentPlayerId = "b";
  expect(turnDuration(clock)).toBe(120000);
});

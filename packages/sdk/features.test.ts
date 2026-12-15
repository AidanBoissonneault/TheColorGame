import { expect, test } from "vitest";
import { createSquareArena } from "@byaidan/sdk/board";
import { clocks, pauseClock, turnDuration, type ClockState } from "@byaidan/sdk/timer";

test("a board needs no room", () => {
  expect(createSquareArena(5).cells).toHaveLength(25);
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

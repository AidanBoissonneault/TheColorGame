import { expect, test } from "vitest";
import { applyCommand, clocks, expireTurn } from "./fixtures-api";
import { action, lobby, playing, NOW } from "./fixtures";

test("only hosts can change clocks in the lobby and changing resets readiness", () => {
  const state = action(lobby(), "p2", { type: "ready", ready: true });
  const choice = { type: "set_timers", preset: "bulletPlus" } as const;
  expect(() => action(state, "p2", choice)).toThrow(/host/);
  expect(() => action(playing(), "p1", choice)).toThrow(/lobby/);
  const changed = action(state, "p1", choice);
  expect(changed.players[1]!.ready).toBe(false);
  expect(changed.timers?.incrementSeconds).toBe(1);
});
test("banks subtract elapsed time and credit one increment per turn", () => {
  let state = playing();
  state.timers = clocks.blitzPlus;
  state.deadline = NOW + 300000;
  state = applyCommand(
    state,
    "p1",
    { type: "place", pieces: [{ x: 0, y: 0, color: "A" }] },
    NOW + 9000,
  );
  expect(state.remainingMs?.p1).toBe(294000);
  state = applyCommand(
    state,
    "p2",
    {
      type: "place",
      pieces: [
        { x: 1, y: 1, color: "B" },
        { x: 2, y: 2, color: "C" },
      ],
    },
    NOW + 12000,
  );
  expect(state.deadline).toBe(NOW + 306000);
  expect(expireTurn(state, state.deadline!).winnerId).toBe("p2");
});
test("only the active challenger can pause their clock without a bonus", () => {
  let state = playing(3);
  state.timers = clocks.bulletPlus;
  state.deadline = NOW + 120000;
  state = action(state, "p1", {
    type: "place",
    pieces: [{ x: 0, y: 0, color: "A" }],
  });
  const deadline = state.deadline;
  expect(() => applyCommand(state, "p3", { type: "challenge" }, NOW + 5000)).toThrow(/Wait/);
  expect(state.deadline).toBe(deadline);
  state = applyCommand(state, "p2", { type: "challenge" }, NOW + 5000);
  expect(state.remainingMs?.p2).toBe(115000);
  expect(state.deadline).toBe(NOW + 35000);
  state = expireTurn(state, NOW + 35000);
  expect(state.currentPlayerId).toBe("p3");
  expect(state.deadline).toBe(NOW + 155000);
});

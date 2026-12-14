import { afterEach, expect, test, vi } from "vitest";
import { createSquareArena, validateProof } from "@byaidan/sdk/board";
import { type RoomState } from "@byaidan/sdk/room";
import { bots, presets, priority, findProof } from "./bot";
import { soloMatch } from "./match";

afterEach(() => {
  vi.useRealTimers();
});

test.each(bots)("$name opens and defends on every preset", (bot) => {
  vi.useFakeTimers();
  for (const arena of presets) {
    let state!: RoomState;
    const match = soloMatch(bot, arena, (next) => (state = next));
    expect(state.arena).toEqual(arena);
    expect(presets).toContainEqual(state.submissions.bot);
    vi.advanceTimersByTime(3000);
    if (state.turnNumber === 0) {
      match.play({
        type: "place",
        pieces: [{ ...arena.cells[0]!, color: "A" }],
      });
      vi.advanceTimersByTime(1500);
    }
    expect(state.currentPlayerId).toBe("human");
    expect(state.previousPlayerId).toBe("bot");
    match.play({ type: "challenge" });
    vi.advanceTimersByTime(1500);
    expect(state.phase).toBe("finished");
    match.stop();
  }
});
test("solo rematches reset the selected clock", () => {
  vi.useFakeTimers();
  let state!: RoomState;
  const match = soloMatch(
    bots[0],
    null,
    (next) => (state = next),
    "bulletPlus",
  );
  for (let round = 0; round < 2; round++) {
    if (round) match.play({ type: "play_again" });
    match.play({ type: "choose_order", firstPlayerId: "human" });
    expect(state.deadline).toBe(Date.now() + 120000);
    vi.advanceTimersByTime(120000);
    expect(state.winnerId).toBe("bot");
  }
  match.stop();
});

test("skip gives the player order choice and enforces the clock", () => {
  vi.useFakeTimers();
  let state!: RoomState;
  const match = soloMatch(bots[3], null, (next) => (state = next));
  expect(state.arenaOwnerId).toBe("bot");
  match.play({ type: "choose_order", firstPlayerId: "human" });
  vi.advanceTimersByTime(180000);
  expect(state.winnerId).toBe("bot");
  match.play({ type: "play_again" });
  expect(state.phase).toBe("order_choice");
  match.stop();
});
test("Echo changes priorities with the player's preferred region", () => {
  const arena = createSquareArena(8);
  const score = (x: number, played: number) =>
    priority(bots[3], { x, y: 1 }, arena, [{ x: played, y: 0, color: "A" }]);
  expect(score(0, 0)).toBeGreaterThan(score(7, 0));
  expect(score(0, 7)).toBeLessThan(score(7, 7));
});
test("routes a fixed pair and a missing partner without overlap", () => {
  const arena = createSquareArena(8);
  const pieces = [
    { x: 0, y: 0, color: "A" },
    { x: 7, y: 0, color: "A" },
    { x: 0, y: 2, color: "B" },
  ];
  const proof = findProof(arena, pieces, 5000);
  expect(proof).not.toBeNull();
  validateProof(arena, pieces, proof!);
  expect(findProof(arena, pieces, 1)).toBeNull();
});

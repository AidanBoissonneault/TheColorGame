import { applyCommand, createRoomState, createSquareArena } from "./fixtures-api";
import type { Arena, GameAction, Player, RandomInt, RoomState } from "./fixtures-api";

export const NOW = 1_000_000;
export const player = (id: string, seat = 0): Player => ({
  id,
  name: `Player ${id}`,
  seat,
  ready: false,
  eliminated: false,
});
export function lobby(count = 2): RoomState {
  const state = createRoomState("room-1", "ABCDE", player("p1"));
  state.players = Array.from({ length: count }, (_, index) =>
    player(`p${index + 1}`, index),
  );
  return state;
}
export function action(
  state: RoomState,
  actor: string,
  command: GameAction,
  randomInt: RandomInt = () => 0,
): RoomState {
  return applyCommand(state, actor, command, NOW, randomInt);
}
export function submissions(count = 2): RoomState {
  let state = lobby(count);
  for (const entry of state.players)
    state = action(state, entry.id, { type: "ready", ready: true });
  return action(state, "p1", { type: "start" });
}
export function playing(
  count = 2,
  arena: Arena = createSquareArena(9),
): RoomState {
  let state = submissions(count);
  for (const entry of state.players)
    state = action(state, entry.id, {
      type: "submit_arena",
      arena: entry.id === "p1" ? createSquareArena(9) : null,
    });
  state = action(state, state.chooserId!, {
    type: "choose_order",
    firstPlayerId: "p1",
  });
  // Some tests deliberately start from historical snapshots with preset pieces
  // or legacy dimensions. New submissions themselves are shape-only and <=16.
  state.arena = structuredClone(arena);
  state.pieces = structuredClone(arena.pieces);
  return state;
}
export function challenged(count = 2): RoomState {
  let state = playing(count);
  state = action(state, "p1", {
    type: "place",
    pieces: [{ x: 0, y: 0, color: "A" }],
  });
  return action(state, "p2", { type: "challenge" });
}

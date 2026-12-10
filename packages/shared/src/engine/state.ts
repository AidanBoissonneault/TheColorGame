import type { Player, RoomState } from "../types";

export function createRoomState(
  id: string,
  code: string,
  host: Player,
): RoomState {
  return {
    id,
    code,
    hostId: host.id,
    revision: 0,
    phase: "lobby",
    players: [{ ...host, ready: false, eliminated: false }],
    submissions: {},
    arena: null,
    arenaOwnerId: null,
    chooserId: null,
    order: [],
    currentPlayerId: null,
    previousPlayerId: null,
    turnNumber: 0,
    pieces: [],
    challenge: null,
    proof: null,
    deadline: null,
    winnerId: null,
    initialPlayerCount: 0,
  };
}
export const activePlayers = (state: RoomState): Player[] =>
  state.players.filter((player) => !player.eliminated);
export function nextActivePlayer(state: RoomState, afterId: string): string {
  const order = state.order.length
    ? state.order
    : state.players
        .slice()
        .sort((a, b) => a.seat - b.seat)
        .map((player) => player.id);
  const start = order.indexOf(afterId);
  for (let step = 1; step <= order.length; step++) {
    const id = order[(start + step) % order.length]!;
    if (state.players.some((player) => player.id === id && !player.eliminated))
      return id;
  }
  throw new Error("No active player remains.");
}

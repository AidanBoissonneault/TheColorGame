import { MAX_PLAYERS, TURN_DURATION_MS } from "../constants";
import { ensure } from "../errors";
import type { GameAction, RandomInt, RoomState } from "../types";
import { validateArenaSubmission } from "../validation/arena";
import { selectArena } from "./selection";
import { activePlayers } from "./state";

export function applySetupAction(
  state: RoomState,
  actorId: string,
  action: GameAction,
  now: number,
  randomInt: RandomInt,
): boolean {
  switch (action.type) {
    case "ready":
      ensure(
        state.phase === "lobby",
        "WRONG_PHASE",
        "Readiness can only change in the lobby.",
      );
      state.players.find((player) => player.id === actorId)!.ready =
        action.ready;
      return true;
    case "start": {
      ensure(
        state.phase === "lobby",
        "WRONG_PHASE",
        "This game has already started.",
      );
      ensure(
        actorId === state.hostId,
        "HOST_ONLY",
        "Only the host can start the game.",
      );
      const players = activePlayers(state);
      ensure(
        players.length >= 2 && players.length <= MAX_PLAYERS,
        "PLAYER_COUNT",
        "A game needs 2–8 players.",
      );
      state.initialPlayerCount = players.length;
      state.phase = "arena_submission";
      return true;
    }
    case "submit_arena":
      ensure(
        state.phase === "arena_submission",
        "WRONG_PHASE",
        "Arena submission is closed.",
      );
      ensure(
        !Object.hasOwn(state.submissions, actorId),
        "ALREADY_SUBMITTED",
        "Your arena choice has already been submitted.",
      );
      if (action.arena)
        validateArenaSubmission(action.arena, activePlayers(state).length);
      state.submissions[actorId] = action.arena
        ? structuredClone(action.arena)
        : null;
      if (
        activePlayers(state).every((player) =>
          Object.hasOwn(state.submissions, player.id),
        )
      )
        selectArena(state, randomInt);
      return true;
    case "choose_order": {
      ensure(
        state.phase === "order_choice",
        "WRONG_PHASE",
        "Turn order cannot be chosen now.",
      );
      ensure(
        actorId === state.chooserId,
        "CHOOSER_ONLY",
        "Only the selected player can choose the opening player.",
      );
      const players = activePlayers(state).sort((a, b) => a.seat - b.seat);
      ensure(
        players.some((player) => player.id === action.firstPlayerId),
        "INVALID_PLAYER",
        "Choose an active player.",
      );
      state.order = [
        action.firstPlayerId,
        ...players
          .filter((player) => player.id !== action.firstPlayerId)
          .map((player) => player.id),
      ];
      state.currentPlayerId = action.firstPlayerId;
      state.phase = "playing";
      state.deadline = now + TURN_DURATION_MS;
      return true;
    }
    default:
      return false;
  }
}

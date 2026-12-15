import { clocks } from "@byaidan/sdk/timer";
import { DEFAULT_BOARD_SIZE_RANGE } from "@byaidan/sdk/board";
import { MAX_PLAYERS } from "../constants";
import { ensure } from "@byaidan/sdk/errors";
import type { GameAction, RandomInt, RoomState } from "../types";
import { validateArenaSubmission } from "@byaidan/sdk/board";
import { selectArena } from "./selection";
import { activePlayers } from "./state";
import { turnDuration } from "@byaidan/sdk/timer";

export function applySetupAction(
  state: RoomState,
  actorId: string,
  action: GameAction,
  now: number,
  randomInt: RandomInt,
): boolean {
  switch (action.type) {
    case "set_timers": {
      ensure(state.phase === "lobby", "WRONG_PHASE", "Change clocks in the lobby.");
      ensure(actorId === state.hostId, "HOST_ONLY", "Only the host can change clocks.");
      const { turnSeconds, proofSeconds, incrementSeconds } = clocks[action.preset];
      if (state.timers?.turnSeconds !== turnSeconds || state.timers.proofSeconds !== proofSeconds || state.timers.incrementSeconds !== incrementSeconds) {
        state.timers = { turnSeconds, proofSeconds, incrementSeconds };
        state.players.forEach(player => { player.ready = false; });
      }
      return true;
    }
    case "set_tile":
      ensure(state.phase === "lobby", "WRONG_PHASE", "Change tiles in the lobby.");
      ensure(actorId === state.hostId, "HOST_ONLY", "Only the host can change tiles.");
      if ((state.tile ?? "square") !== action.tile) {
        state.tile = action.tile;
        state.players.forEach(player => { player.ready = false; });
      }
      return true;
    case "ready":
      ensure(
        state.phase === "lobby",
        "WRONG_PHASE",
        "Readiness can only change in the lobby.",
      );
      state.players.find((player) => player.id === actorId)!.ready =
        action.ready;
      return true;
    case "set_board_size_range":
      ensure(state.phase === "lobby", "WRONG_PHASE", "Board size can only change in the lobby.");
      ensure(actorId === state.hostId, "HOST_ONLY", "Only the host can change board size.");
      ensure(action.min <= action.max, "INVALID_BOARD_RANGE", "Minimum board size cannot exceed maximum.");
      if (state.boardSizeRange?.min !== action.min || state.boardSizeRange?.max !== action.max) {
        state.boardSizeRange = { min: action.min, max: action.max };
        state.players.forEach((player) => { player.ready = false; });
      }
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
      const submission = action.arena ? structuredClone(action.arena) : null;
      if (submission) {
        if (state.tile || submission.tile) submission.tile = state.tile ?? "square";
        validateArenaSubmission(submission, activePlayers(state).length, state.boardSizeRange ?? DEFAULT_BOARD_SIZE_RANGE);
      }
      state.submissions[actorId] = submission;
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
      state.deadline = now + turnDuration(state);
      return true;
    }
    default:
      return false;
  }
}

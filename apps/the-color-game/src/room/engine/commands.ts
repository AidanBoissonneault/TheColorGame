import { ensure } from "@byaidan/sdk/errors";
import { gameActionSchema } from "../schemas";
import type { GameAction, RandomInt, RoomState } from "../types";
import { createRoomState } from "./state";
import { eliminatePlayer, forfeitPlayer } from "./elimination";
import { applyPlayAction } from "./play";
import { secureRandomInt } from "./selection";
import { applySetupAction } from "./setup";

export function applyCommand(
  state: RoomState,
  actorId: string,
  action: GameAction,
  now: number,
  randomInt: RandomInt = secureRandomInt,
): RoomState {
  const parsed = gameActionSchema.safeParse(action);
  ensure(
    parsed.success,
    "INVALID_ACTION",
    parsed.success
      ? ""
      : (parsed.error.issues[0]?.message ?? "Invalid action."),
  );
  const actor = state.players.find((player) => player.id === actorId);
  ensure(actor, "NOT_A_PLAYER", "Join this room before playing.");
  if (parsed.data.type === "play_again") {
    ensure(
      state.phase === "finished",
      "WRONG_PHASE",
      "The game has not finished.",
    );
    const players = state.players.map((player) => ({
      ...player,
      ready: false,
      eliminated: false,
    }));
    const host =
      players.find((player) => player.id === state.hostId) ?? players[0]!;
    const next = createRoomState(state.id, state.code, host);
    next.players = players;
    next.tile = state.tile;
    next.boardSizeRange = state.boardSizeRange;
    next.timers = state.timers;
    next.revision = state.revision + 1;
    return next;
  }
  if (parsed.data.type === "leave_room") {
    ensure(
      state.phase === "finished" || state.phase === "lobby",
      "WRONG_PHASE",
      "Leave from the lobby or results.",
    );
    const next = structuredClone(state);
    next.players = next.players.filter((player) => player.id !== actorId);
    if (next.hostId === actorId && next.players[0])
      next.hostId = next.players[0].id;
    next.revision++;
    return next;
  }
  ensure(!actor.eliminated, "ELIMINATED", "You have been eliminated.");
  ensure(
    state.phase !== "finished",
    "GAME_FINISHED",
    "This game has finished.",
  );
  ensure(
    state.deadline === null || now < state.deadline,
    "TURN_EXPIRED",
    "The server deadline for this turn has elapsed.",
  );
  const next = structuredClone(state);
  if (parsed.data.type === "forfeit")
    forfeitPlayer(next, actorId, now, randomInt);
  else if (!applySetupAction(next, actorId, parsed.data, now, randomInt))
    applyPlayAction(next, actorId, parsed.data, now);
  next.revision++;
  return next;
}

export function expireTurn(state: RoomState, now: number): RoomState {
  if (
    state.deadline === null ||
    now < state.deadline ||
    state.phase === "finished"
  )
    return state;
  if (
    !["playing", "proof", "recovery"].includes(state.phase) ||
    !state.currentPlayerId
  )
    return state;
  const next = structuredClone(state);
  const loser = next.currentPlayerId!;
  const anchor = next.challenge?.challengerId ?? loser;
  eliminatePlayer(next, loser, now, anchor);
  next.revision++;
  return next;
}

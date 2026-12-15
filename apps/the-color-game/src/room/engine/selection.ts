import { DEFAULT_BOARD_SIZE_RANGE } from "@byaidan/sdk/board";
import { createSquareArena } from "@byaidan/sdk/board";
import { ensure } from "@byaidan/sdk/errors";
import type { RandomInt, RoomState } from "../types";
import { activePlayers } from "./state";

export function secureRandomInt(maxExclusive: number): number {
  ensure(
    Number.isInteger(maxExclusive) && maxExclusive > 0,
    "INVALID_RANDOM_RANGE",
    "Random range must be positive.",
  );
  const range = 0x100000000;
  const ceiling = range - (range % maxExclusive);
  const buffer = new Uint32Array(1);
  do {
    crypto.getRandomValues(buffer);
  } while (buffer[0]! >= ceiling);
  return buffer[0]! % maxExclusive;
}

export function selectArena(state: RoomState, randomInt: RandomInt): void {
  const players = activePlayers(state);
  ensure(
    players.every((player) => Object.hasOwn(state.submissions, player.id)),
    "MISSING_SUBMISSION",
    "Every player must submit an arena or skip.",
  );
  const submitted = players.filter(
    (player) => state.submissions[player.id] !== null,
  );
  const skipped = players.filter(
    (player) => state.submissions[player.id] === null,
  );
  if (submitted.length === 0) {
    const range = state.boardSizeRange ?? DEFAULT_BOARD_SIZE_RANGE;
    state.arena = createSquareArena(range.min + randomInt(range.max - range.min + 1));
    state.arena.tile = state.tile ?? "square";
    state.arenaOwnerId = null;
    state.chooserId = players[randomInt(players.length)]!.id;
  } else {
    const owner =
      submitted.length === 1
        ? submitted[0]!
        : submitted[randomInt(submitted.length)]!;
    state.arena = structuredClone(state.submissions[owner.id]!);
    state.arenaOwnerId = owner.id;
    const eligible =
      submitted.length === 1
        ? skipped
        : players.filter((player) => player.id !== owner.id);
    state.chooserId =
      eligible.length === 1
        ? eligible[0]!.id
        : eligible[randomInt(eligible.length)]!.id;
  }
  state.pieces = structuredClone(state.arena.pieces);
  state.phase = "order_choice";
}

/** Replace a departing chooser from the same eligible pool without reselection of the arena. */
export function replaceChooser(state: RoomState, randomInt: RandomInt): void {
  const active = activePlayers(state);
  const submitted = Object.entries(state.submissions).filter(
    ([, arena]) => arena !== null,
  );
  let eligible: typeof active;
  if (submitted.length === 0) {
    eligible = active;
  } else if (submitted.length === 1) {
    eligible = active.filter((player) => state.submissions[player.id] === null);
  } else {
    const ownerId =
      state.arenaOwnerId ??
      submitted.find(
        ([, arena]) => JSON.stringify(arena) === JSON.stringify(state.arena),
      )?.[0];
    eligible = active.filter((player) => player.id !== ownerId);
  }
  // Legacy room snapshots lack arenaOwnerId. If their selected snapshot cannot be
  // matched to a submission, keep replacement deterministic and exclude the leaver.
  if (eligible.length === 0) eligible = active;
  state.chooserId =
    eligible.length === 1
      ? eligible[0]!.id
      : eligible[randomInt(eligible.length)]!.id;
}

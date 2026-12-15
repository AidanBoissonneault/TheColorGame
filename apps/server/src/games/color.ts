import { validateProofDraft } from "../../../the-color-game/src/proof";
import { colorEvents } from "./color-events";
import { colorProjections } from "./color-projections";
import { applyCommand, commandSchema, createRoomState, expireTurn, MAX_PLAYERS, previewSchema, type RoomState } from "../../../the-color-game/src/room";
import { isCellOnBoard } from "@byaidan/sdk/board";

export const color = {
  version: 1,
  preview: colorPreview,
  events: colorEvents,
  projections: colorProjections,
  project: (room: RoomState) => room,
  replayAction: (action: unknown) => action,
  create: createRoomState,
  command: commandSchema,
  apply: applyCommand,
  expire: expireTurn,
  maxPlayers: MAX_PLAYERS,
};

export function colorPreview(room: RoomState, actorId: string, input: unknown) {
  const parsed = previewSchema.safeParse(input);
  if (!parsed.success) return;
  const preview = parsed.data;
  if (
    room.revision !== preview.revision ||
    room.currentPlayerId !== actorId ||
    !room.arena ||
    room.players.find((player) => player.id === actorId)?.eliminated ||
    (room.deadline !== null && room.deadline <= Date.now())
  )
    return;
  if (room.phase === "playing" && preview.pieces && !preview.proof) {
    const all = [...room.pieces, ...preview.pieces];
    if (
      preview.pieces.length > (room.turnNumber === 0 ? 1 : 2) ||
      new Set(preview.pieces.map((piece) => piece.color)).size !==
        preview.pieces.length ||
      new Set(all.map((piece) => `${piece.x},${piece.y}`)).size !==
        all.length ||
      preview.pieces.some(
        (piece) =>
          !isCellOnBoard(room.arena!, piece) ||
          all.filter((other) => other.color === piece.color).length > 2,
      )
    )
      return;
  } else if (room.phase === "proof" && preview.proof && !preview.pieces) {
    validateProofDraft(room.arena, room.pieces, preview.proof);
  } else return;
  return JSON.stringify({
    ...preview,
    actorId: actorId,
  });
}

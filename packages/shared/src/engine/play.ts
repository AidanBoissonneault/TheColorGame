import {
  MAX_RECOVERY_REMOVALS,
} from "../constants";
import { pauseClock } from "../clocks";
import { ensure } from "../errors";
import { cellKey } from "../geometry";
import type { GameAction, RoomState } from "../types";
import { validatePlacement } from "../validation/placement";
import { validateProof, validateProofDraft } from "../validation/proof";
import { eliminatePlayer } from "./elimination";
import { nextActivePlayer, turnDuration, proofDuration } from "./state";

export function applyPlayAction(
  state: RoomState,
  actorId: string,
  action: GameAction,
  now: number,
): void {
  ensure(state.arena, "NO_ARENA", "The arena has not been selected.");
  if (action.type !== "challenge")
    ensure(
      actorId === state.currentPlayerId,
      "NOT_YOUR_TURN",
      "Wait for your turn.",
    );
  switch (action.type) {
    case "place":
      ensure(
        state.phase === "playing",
        "WRONG_PHASE",
        "Nodes can only be placed during a placement turn.",
      );
      validatePlacement(
        state.arena,
        state.pieces,
        action.pieces,
        state.turnNumber === 0 ? 1 : 2,
      );
      pauseClock(state, now, true);
      state.pieces.push(...structuredClone(action.pieces));
      state.submittedProof = null;
      state.previousPlayerId = actorId;
      state.currentPlayerId = nextActivePlayer(state, actorId);
      state.turnNumber++;
      state.deadline = now + turnDuration(state);
      return;
    case "challenge":
      ensure(
        state.phase === "playing",
        "WRONG_PHASE",
        "An impossible claim is available during your placement turn.",
      );
      ensure(
        state.previousPlayerId &&
          state.previousPlayerId !== actorId &&
          state.players.some(
            (player) =>
              player.id === state.previousPlayerId && !player.eliminated,
          ),
        "NO_PREVIOUS_MOVE",
        "There is no preceding move to challenge.",
      );
      pauseClock(state, now, false);
      state.challenge = {
        challengerId: actorId,
        defenderId: state.previousPlayerId,
      };
      state.currentPlayerId = state.previousPlayerId;
      state.phase = "proof";
      state.proof = { partners: [], paths: [] };
      state.deadline = now + proofDuration(state);
      return;
    case "save_proof":
      ensure(
        state.phase === "proof",
        "WRONG_PHASE",
        "Proof editing is available only during a challenge.",
      );
      validateProofDraft(state.arena, state.pieces, action.proof);
      state.proof = structuredClone(action.proof);
      return;
    case "submit_proof":
      ensure(
        state.phase === "proof" && state.challenge,
        "WRONG_PHASE",
        "There is no challenge to prove.",
      );
      validateProof(state.arena, state.pieces, action.proof);
      state.proof = structuredClone(action.proof);
      eliminatePlayer(
        state,
        state.challenge.challengerId,
        now,
        state.challenge.challengerId,
      );
      state.submittedProof = {
        proof: structuredClone(action.proof),
        pieces: structuredClone(state.pieces),
      };
      return;
    case "recover": {
      ensure(
        state.phase === "recovery",
        "WRONG_PHASE",
        "Node removal is only allowed immediately after an elimination.",
      );
      ensure(
        action.cells.length <= MAX_RECOVERY_REMOVALS,
        "REMOVAL_LIMIT",
        "Remove at most four nodes.",
      );
      const keys = new Set(action.cells.map(cellKey));
      ensure(
        keys.size === action.cells.length,
        "DUPLICATE_REMOVAL",
        "A node can only be removed once.",
      );
      ensure(
        action.cells.every((cell) =>
          state.pieces.some((piece) => cellKey(piece) === cellKey(cell)),
        ),
        "MISSING_NODE",
        "Every selected removal must contain a node.",
      );
      state.pieces = state.pieces.filter((piece) => !keys.has(cellKey(piece)));
      state.submittedProof = null;
      state.phase = "playing";
      // Removal and placement share one turn budget; recovery must not reset the deadline.
      return;
    }
    default:
      ensure(false, "UNKNOWN_ACTION", "This action is not available.");
  }
}

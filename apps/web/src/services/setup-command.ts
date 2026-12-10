import {
  MAX_PLAYERS,
  type GameAction,
  type RoomState,
} from "@color-link/shared";
import { ApiError, loadRoom, sendCommand, type Session } from "./api";

/** Only independent setup decisions may be rebased onto another player's revision. */
export async function dispatchCommand(
  session: Session,
  initialRoom: RoomState,
  action: GameAction,
  accept: (room: RoomState) => void,
): Promise<void> {
  let current = initialRoom;
  for (let attempt = 0; ; attempt++) {
    try {
      accept((await sendCommand(session, current.revision, action)).room);
      return;
    } catch (cause) {
      if (
        !(cause instanceof ApiError) ||
        cause.code !== "STALE_REVISION" ||
        attempt >= MAX_PLAYERS ||
        !["ready", "submit_arena"].includes(action.type)
      )
        throw cause;
      current = (await loadRoom(session)).room;
      accept(current);
      if (action.type === "ready") {
        const player = current.players.find(
          (player) => player.id === session.playerId,
        );
        if (player?.ready === action.ready) return;
        if (current.phase !== "lobby") throw cause;
      }
      if (action.type === "submit_arena") {
        if (Object.hasOwn(current.submissions, session.playerId)) {
          if (
            JSON.stringify(current.submissions[session.playerId]) ===
            JSON.stringify(action.arena)
          )
            return;
          throw cause;
        }
        if (current.phase !== "arena_submission") throw cause;
      }
    }
  }
}

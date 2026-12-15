import type { ReplayEvent } from "./api";

const labels: Record<string, string> = {
  play_again: "Started a new lobby",
  leave_room: "Left the room",
  created: "Opened the room",
  join: "Joined the lobby",
  ready: "Changed readiness",
  set_board_size_range: "Changed board size range",
  set_timers: "Changed time limits",
  start: "Started arena building",
  submit_arena: "Submitted an arena decision",
  choose_order: "Chose turn order",
  place: "Placed pieces",
  challenge: "Declared impossible",
  save_proof: "Saved proof progress",
  submit_proof: "Proved the connections",
  recover: "Removed recovery nodes",
  forfeit: "Forfeited",
  deadline: "Turn deadline elapsed",
};
export function replayLabel(event: ReplayEvent): string {
  const actor =
    event.room.players.find((player) => player.id === event.actorId)?.name ??
    "Server";
  return `${actor} · ${labels[event.type] ?? event.type}`;
}

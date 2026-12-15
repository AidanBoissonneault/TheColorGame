import type { Proof } from "../proof";
import type { Arena, Cell, Piece } from "@byaidan/sdk/board";
import type { Player } from "@byaidan/platform/contracts";
export type { Player };
export interface Challenge {
  challengerId: string;
  defenderId: string;
}
export type Phase =
  | "lobby"
  | "arena_submission"
  | "order_choice"
  | "playing"
  | "proof"
  | "recovery"
  | "finished";
export interface RoomState {
  gameId?: "color";
  idleUntil?: number;
  hasPlayed?: boolean;
  id: string;
  code: string;
  hostId: string;
  revision: number;
  phase: Phase;
  players: Player[];
  submissions: Record<string, Arena | null>;
  arena: Arena | null;
  /** Arena owner used to keep chooser replacements outside the selected owner's seat. Missing on legacy snapshots. */
  arenaOwnerId?: string | null;
  chooserId: string | null;
  order: string[];
  currentPlayerId: string | null;
  previousPlayerId: string | null;
  turnNumber: number;
  pieces: Piece[];
  challenge: Challenge | null;
  proof: Proof | null;
  submittedProof?: { proof: Proof; pieces: Piece[] } | null;
  deadline: number | null;
  winnerId: string | null;
  initialPlayerCount: number;
  tile?: import("@byaidan/sdk/board").Tile;
  boardSizeRange?: { min: number; max: number };
  timers?: import("@byaidan/sdk/timer").Timers;
  remainingMs?: Record<string, number>;
}
export type GameAction =
  | { type: "set_tile"; tile: import("@byaidan/sdk/board").Tile }
  | { type: "set_timers"; preset: import("@byaidan/sdk/timer").ClockId }
  | { type: "play_again" }
  | { type: "leave_room" }
  | { type: "ready"; ready: boolean }
  | { type: "set_board_size_range"; min: number; max: number }
  | { type: "start" }
  | { type: "submit_arena"; arena: Arena | null }
  | { type: "choose_order"; firstPlayerId: string }
  | { type: "place"; pieces: Piece[] }
  | { type: "challenge" }
  | { type: "save_proof"; proof: Proof }
  | { type: "submit_proof"; proof: Proof }
  | { type: "recover"; cells: Cell[] }
  | { type: "forfeit" };
export interface Command {
  commandId: string;
  expectedRevision: number;
  action: GameAction;
}
export type RandomInt = (maxExclusive: number) => number;

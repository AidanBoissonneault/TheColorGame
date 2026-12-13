export interface Cell {
  x: number;
  y: number;
}
export interface Piece extends Cell {
  color: string;
}
export interface Arena {
  name: string;
  width: number;
  height: number;
  cells: Cell[];
  pieces: Piece[];
}
export interface Player {
  username?: string;
  id: string;
  name: string;
  seat: number;
  ready: boolean;
  eliminated: boolean;
}
export interface ProofPath {
  color: string;
  cells: Cell[];
}
export interface Proof {
  partners: Piece[];
  paths: ProofPath[];
}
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
  boardSizeRange?: { min: number; max: number };
  timers?: import("./clocks").Timers;
  remainingMs?: Record<string, number>;
}
export type GameAction =
  | { type: "set_timers"; preset: import("./clocks").ClockId }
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

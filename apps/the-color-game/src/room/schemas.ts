import { proofSchema } from "../proof";
import { z } from "zod";
import { clockIds } from "@byaidan/sdk/timer";
import { MAX_BOARD_SIZE, MIN_ROOM_BOARD_SIZE, MAX_RECOVERY_REMOVALS, arenaSchema, cellSchema, pieceSchema } from "@byaidan/sdk/board";

export { playerNameSchema, roomCodeSchema } from "@byaidan/platform/contracts";
export const previewSchema = z
  .object({
    type: z.literal("preview"),
    revision: z.number().int().nonnegative(),
    pieces: z.array(pieceSchema).max(2).optional(),
    proof: proofSchema.optional(),
  })
  .strict();
export const gameActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("play_again") }).strict(),
  z.object({ type: z.literal("leave_room") }).strict(),
  z.object({ type: z.literal("ready"), ready: z.boolean() }).strict(),
  z.object({ type: z.literal("set_tile"), tile: z.enum(["square","triangle","hexagon"]) }).strict(),
  z.object({ type: z.literal("set_timers"), preset: z.enum(clockIds) }).strict(),
  z.object({ type: z.literal("set_board_size_range"), min: z.number().int().min(MIN_ROOM_BOARD_SIZE).max(MAX_BOARD_SIZE), max: z.number().int().min(MIN_ROOM_BOARD_SIZE).max(MAX_BOARD_SIZE) }).strict(),
  z.object({ type: z.literal("start") }).strict(),
  z
    .object({ type: z.literal("submit_arena"), arena: arenaSchema.nullable() })
    .strict(),
  z
    .object({
      type: z.literal("choose_order"),
      firstPlayerId: z.string().min(1).max(100),
    })
    .strict(),
  z
    .object({
      type: z.literal("place"),
      pieces: z.array(pieceSchema).min(1).max(2),
    })
    .strict(),
  z.object({ type: z.literal("challenge") }).strict(),
  z.object({ type: z.literal("save_proof"), proof: proofSchema }).strict(),
  z.object({ type: z.literal("submit_proof"), proof: proofSchema }).strict(),
  z
    .object({
      type: z.literal("recover"),
      cells: z.array(cellSchema).max(MAX_RECOVERY_REMOVALS),
    })
    .strict(),
  z.object({ type: z.literal("forfeit") }).strict(),
]);
export const commandSchema = z
  .object({
    commandId: z.string().min(1).max(100),
    expectedRevision: z.number().int().nonnegative(),
    action: gameActionSchema,
  })
  .strict();

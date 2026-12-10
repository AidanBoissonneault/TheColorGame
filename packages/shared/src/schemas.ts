import { z } from "zod";
import { MAX_BOARD_SIZE, MIN_ROOM_BOARD_SIZE, MAX_RECOVERY_REMOVALS, MIN_TIMER_SECONDS, MAX_TIMER_SECONDS } from "./constants";
import { COLOR_IDS, COLOR_ID_SET } from "./palette";

export const playerNameSchema = z
  .string()
  .trim()
  .min(1, "Enter your name.")
  .max(24, "Use at most 24 characters.");
export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJ-NP-Z2-9]{6}$/, "Enter a six-character room code.");
export const cellSchema = z
  .object({
    x: z
      .number()
      .int()
      .min(0)
      .max(MAX_BOARD_SIZE - 1),
    y: z
      .number()
      .int()
      .min(0)
      .max(MAX_BOARD_SIZE - 1),
  })
  .strict();
export const colorSchema = z
  .string()
  .refine((value) => COLOR_ID_SET.has(value), "Choose a valid token.");
export const pieceSchema = cellSchema.extend({ color: colorSchema });
export const arenaSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    width: z.number().int().min(1).max(MAX_BOARD_SIZE),
    height: z.number().int().min(1).max(MAX_BOARD_SIZE),
    cells: z
      .array(cellSchema)
      .min(1)
      .max(MAX_BOARD_SIZE * MAX_BOARD_SIZE),
    pieces: z.array(pieceSchema).max(COLOR_IDS.length * 2),
  })
  .strict();
export const proofPathSchema = z
  .object({
    color: colorSchema,
    cells: z.array(cellSchema).max(MAX_BOARD_SIZE * MAX_BOARD_SIZE),
  })
  .strict();
export const proofSchema = z
  .object({
    partners: z.array(pieceSchema).max(COLOR_IDS.length),
    paths: z.array(proofPathSchema).max(COLOR_IDS.length),
  })
  .strict();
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
  z.object({ type: z.literal("set_board_size_range"), min: z.number().int().min(MIN_ROOM_BOARD_SIZE).max(MAX_BOARD_SIZE), max: z.number().int().min(MIN_ROOM_BOARD_SIZE).max(MAX_BOARD_SIZE) }).strict(),
  z.object({ type: z.literal("set_timers"), turnSeconds: z.number().int().min(MIN_TIMER_SECONDS).max(MAX_TIMER_SECONDS), proofSeconds: z.number().int().min(MIN_TIMER_SECONDS).max(MAX_TIMER_SECONDS) }).strict(),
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

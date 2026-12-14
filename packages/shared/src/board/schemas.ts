import { z } from "zod";
import { MAX_BOARD_SIZE } from "./constants";
import { COLOR_IDS, COLOR_ID_SET } from "../visuals/palette";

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
    tile: z.enum(["square", "triangle", "hexagon"]).optional(),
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

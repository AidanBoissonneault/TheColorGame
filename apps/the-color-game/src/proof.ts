import { z } from "zod";
import { COLOR_IDS } from "@byaidan/sdk/visuals";
import { ensure } from "@byaidan/sdk/errors";
import {
  MAX_BOARD_SIZE,
  MIN_PATH_CELLS,
  adjacent,
  cellKey,
  sameCell,
  cellSchema,
  colorSchema,
  pieceSchema,
  validatePieceLayout,
  type Cell,
  type Arena,
  type Piece,
} from "@byaidan/sdk/board";

export interface ProofPath {
  color: string;
  cells: Cell[];
}
export interface Proof {
  partners: Piece[];
  paths: ProofPath[];
}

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

export function validateProofDraft(
  arena: Arena,
  pieces: Piece[],
  proof: Proof,
): void {
  const parsed = proofSchema.safeParse(proof);
  ensure(parsed.success, "INVALID_PROOF", "The proof contains invalid fields.");
  const represented = new Set(pieces.map((piece) => piece.color));
  for (const partner of proof.partners) {
    ensure(
      represented.has(partner.color),
      "EXTRA_PARTNER",
      "A proof can only add partners for colors already on the board.",
    );
    ensure(
      pieces.filter((piece) => piece.color === partner.color).length === 1,
      "EXTRA_PARTNER",
      "Only an unpaired color can receive a proof partner.",
    );
  }
  validatePieceLayout(arena, [...pieces, ...proof.partners]);
  ensure(
    new Set(proof.paths.map((path) => path.color)).size === proof.paths.length,
    "DUPLICATE_PATH",
    "Draw only one path for each color.",
  );
  const playable = new Set(arena.cells.map(cellKey));
  for (const path of proof.paths) {
    ensure(
      represented.has(path.color),
      "EXTRA_PATH",
      "A path must belong to a color on the board.",
    );
    ensure(
      path.cells.every(
        (cell) =>
          cell.x < arena.width &&
          cell.y < arena.height &&
          playable.has(cellKey(cell)),
      ),
      "OFF_MAP",
      "Every proof path cell must be on the playable map.",
    );
  }
}

export function validateProof(
  arena: Arena,
  pieces: Piece[],
  proof: Proof,
): void {
  validateProofDraft(arena, pieces, proof);
  const allPieces = [...pieces, ...proof.partners];
  const represented = [...new Set(pieces.map((piece) => piece.color))];
  ensure(
    proof.paths.length === represented.length,
    "MISSING_PATH",
    "Connect every color represented on the board.",
  );
  const used = new Set<string>();
  for (const color of represented) {
    const endpoints = allPieces.filter((piece) => piece.color === color);
    ensure(
      endpoints.length === 2,
      "MISSING_PARTNER",
      `Place the missing ${color} partner before submitting proof.`,
    );
    const path = proof.paths.find((candidate) => candidate.color === color);
    ensure(path, "MISSING_PATH", `Draw a path for ${color}.`);
    ensure(
      path.cells.length >= MIN_PATH_CELLS,
      "SHORT_PATH",
      `The ${color} path must use at least six cells, including its nodes.`,
    );
    const first = path.cells[0]!;
    const last = path.cells[path.cells.length - 1]!;
    ensure(
      (sameCell(first, endpoints[0]!) && sameCell(last, endpoints[1]!)) ||
        (sameCell(first, endpoints[1]!) && sameCell(last, endpoints[0]!)),
      "WRONG_ENDPOINTS",
      `The ${color} path must start and finish at its matching nodes.`,
    );
    for (let index = 0; index < path.cells.length; index++) {
      const cell = path.cells[index]!;
      const key = cellKey(cell);
      ensure(
        !used.has(key),
        "PATH_OVERLAP",
        "Paths cannot share or repeat any cell.",
      );
      used.add(key);
      ensure(
        !allPieces.some(
          (piece) => piece.color !== color && sameCell(piece, cell),
        ),
        "BLOCKED_PATH",
        "A path cannot pass through another color’s node.",
      );
      if (index > 0) {
        const previous = path.cells[index - 1]!;
        ensure(
          adjacent(cell, previous, arena.tile),
          "DISCONNECTED_PATH",
          arena.tile && arena.tile !== "square"
            ? "Path cells must connect across shared edges."
            : "Path cells must connect horizontally or vertically.",
        );
      }
    }
  }
}

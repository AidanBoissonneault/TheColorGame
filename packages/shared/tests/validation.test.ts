import { describe, expect, it } from "vitest";
import {
  COLOR_IDS,
  PALETTE,
  colorSchema,
  commandSchema,
  createSquareArena,
  isCellOnBoard,
  validateArena,
  validateArenaSubmission,
  validatePlacement,
  validateProof,
} from "../src";
import type { Arena, Piece, Proof } from "../src";

const line = (y = 0) => Array.from({ length: 6 }, (_, x) => ({ x, y }));
const single: Piece[] = [{ x: 0, y: 0, color: "A" }];
const validProof = (): Proof => ({
  partners: [{ x: 5, y: 0, color: "A" }],
  paths: [{ color: "A", cells: line() }],
});

describe("palette and map validation", () => {
  it("provides 16 stable unique labeled colors", () => {
    expect(PALETTE).toHaveLength(16);
    expect(new Set(PALETTE.map((entry) => entry.color)).size).toBe(16);
    expect(COLOR_IDS.join("")).toBe("ABCDEFGHIJKLMNOP");
    for (const entry of PALETTE) {
      expect(entry.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(colorSchema.safeParse(entry.id).success).toBe(true);
    }
    expect(colorSchema.safeParse("Q").success).toBe(false);
    expect(colorSchema.safeParse("Z").success).toBe(false);
  });
  it("supports the full 32 by 32 editor and rejects oversize boards", () => {
    expect(createSquareArena(32).cells).toHaveLength(1024);
    expect(() => createSquareArena(33)).toThrow();
    expect(() => validateArena(createSquareArena(32), 8)).not.toThrow();
  });
  it("limits new arenas to 16×16 while preserving legacy 32×32 shape and pieces", () => {
    const legacy = createSquareArena(32);
    legacy.pieces = [{ x: 31, y: 31, color: "A" }];
    expect(() => validateArena(legacy, 2)).not.toThrow();
    expect(() => validateArenaSubmission(legacy, 2)).toThrow(/16 × 16/);
    expect(() => validateArenaSubmission(createSquareArena(17), 2)).toThrow(
      /16 × 16/,
    );
  });
  it("requires new submissions to contain shape only", () => {
    const arena = createSquareArena(9);
    arena.pieces = [{ x: 0, y: 0, color: "A" }];
    expect(() => validateArenaSubmission(arena, 2)).toThrow(/shape only/);
    expect(() =>
      validateArenaSubmission(createSquareArena(9), 2),
    ).not.toThrow();
  });
  it("checks path and opening capacity independently for each disconnected component", () => {
    const threeRegions: Arena = {
      name: "Three playable regions",
      width: 11,
      height: 2,
      cells: [0, 1, 2, 4, 5, 6, 8, 9, 10].flatMap((x) => [
        { x, y: 0 },
        { x, y: 1 },
      ]),
      pieces: [],
    };
    expect(() => validateArenaSubmission(threeRegions, 2)).not.toThrow();
    expect(() => validateArenaSubmission(threeRegions, 8)).toThrow(
      /region 1 needs at least 15/,
    );

    const pathDeadEnd: Arena = {
      name: "Six cells without a six-cell path",
      width: 4,
      height: 4,
      cells: [
        { x: 1, y: 1 },
        { x: 0, y: 1 },
        { x: 2, y: 1 },
        { x: 1, y: 0 },
        { x: 1, y: 2 },
        { x: 1, y: 3 },
      ],
      pieces: [],
    };
    expect(() => validateArenaSubmission(pathDeadEnd, 2)).toThrow(
      /simple path of at least 6/,
    );
  });
  it("checks playable geometry rather than bounds alone", () => {
    const arena = createSquareArena(9);
    arena.cells = arena.cells.filter((cell) => cell.x !== 3 || cell.y !== 3);
    expect(isCellOnBoard(arena, { x: 3, y: 3 })).toBe(false);
    expect(() =>
      validatePlacement(arena, [], [{ x: 3, y: 3, color: "A" }], 1),
    ).toThrow(/playable/);
  });
  it.each([
    { x: -1, y: 0 },
    { x: 9, y: 0 },
    { x: 0.5, y: 0 },
    { x: 0, y: Infinity },
  ])("rejects invalid coordinates %j", (cell) => {
    expect(() =>
      validatePlacement(createSquareArena(9), [], [{ ...cell, color: "A" }], 1),
    ).toThrow();
  });
  it("rejects duplicate and out-of-bounds arena cells", () => {
    const arena = createSquareArena(9);
    arena.cells.push({ x: 0, y: 0 });
    expect(() => validateArena(arena, 2)).toThrow(/duplicate/);
    arena.cells = [
      { x: 10, y: 0 },
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ];
    expect(() => validateArena(arena, 2)).toThrow(/dimensions/);
  });
  it("counts starting nodes toward occupancy and per-color pairs", () => {
    const arena = createSquareArena(9);
    arena.pieces = [
      { x: 0, y: 0, color: "A" },
      { x: 1, y: 0, color: "A" },
      { x: 2, y: 0, color: "A" },
    ];
    expect(() => validateArena(arena, 2)).toThrow(/Both A/);
    arena.pieces = [{ x: 31, y: 31, color: "A" }];
    expect(() => validateArena(arena, 2)).toThrow(/playable/);
  });
  it("requires capacity for the whole opening cycle without solving the board", () => {
    const arena: Arena = {
      name: "Tiny",
      width: 3,
      height: 1,
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
      ],
      pieces: [],
    };
    expect(() => validateArena(arena, 2)).not.toThrow();
    expect(() => validateArena(arena, 3)).toThrow(/at least 5/);
  });
  it("rejects arenas that leave insufficient piece inventory", () => {
    const arena = createSquareArena(9);
    arena.pieces = COLOR_IDS.flatMap((color, i) => [
      { x: (i * 2) % 9, y: Math.floor((i * 2) / 9), color },
      { x: (i * 2 + 1) % 9, y: Math.floor((i * 2 + 1) / 9), color },
    ]);
    expect(() => validateArena(arena, 2)).toThrow(/unused nodes/);
  });
  it("matches exhaustive opening-cycle allocation for all small inventory distributions", () => {
    const canAllocate = (
      counts: number[],
      players: number,
      turn = 0,
    ): boolean => {
      if (turn === players) return true;
      for (let first = 0; first < counts.length; first++) {
        if (!counts[first]) continue;
        const afterFirst = [...counts];
        afterFirst[first]!--;
        if (turn === 0 && canAllocate(afterFirst, players, turn + 1))
          return true;
        if (turn === 0) continue;
        for (let second = first + 1; second < counts.length; second++) {
          if (!afterFirst[second]) continue;
          const afterPair = [...afterFirst];
          afterPair[second]!--;
          if (canAllocate(afterPair, players, turn + 1)) return true;
        }
      }
      return false;
    };
    for (let distribution = 0; distribution < 81; distribution++) {
      const counts = Array.from(
        { length: 4 },
        (_, index) => Math.floor(distribution / 3 ** index) % 3,
      );
      const arena = createSquareArena(9);
      for (let index = 0; index < COLOR_IDS.length; index++) {
        const placedCount = 2 - (counts[index] ?? 0);
        for (let node = 0; node < placedCount; node++) {
          const position = arena.pieces.length;
          arena.pieces.push({
            x: position % 9,
            y: Math.floor(position / 9),
            color: COLOR_IDS[index]!,
          });
        }
      }
      for (let players = 2; players <= 4; players++) {
        let accepted = true;
        try {
          validateArena(arena, players);
        } catch {
          accepted = false;
        }
        expect(
          accepted,
          `remaining=${counts.join(",")} players=${players}`,
        ).toBe(canAllocate(counts, players));
      }
    }
  });
  it("allocates a minimal eight-player inventory on a maximum-sized board", () => {
    const arena = createSquareArena(32);
    arena.pieces = COLOR_IDS.slice(0, 8).flatMap((color, index) => [
      { x: index % 32, y: 0, color },
      { x: index % 32, y: 1, color },
    ]);
    arena.pieces.push({ x: 8, y: 0, color: "I" });
    expect(() => validateArena(arena, 8)).not.toThrow();
  });
});

describe("placement validation", () => {
  const arena = createSquareArena(9);
  it("enforces one opening node and two later nodes", () => {
    expect(() => validatePlacement(arena, [], single, 1)).not.toThrow();
    expect(() => validatePlacement(arena, [], single, 2)).toThrow(/exactly 2/);
  });
  it("requires two different colors", () => {
    expect(() =>
      validatePlacement(
        arena,
        [],
        [
          { x: 0, y: 0, color: "A" },
          { x: 1, y: 0, color: "A" },
        ],
        2,
      ),
    ).toThrow(/different/);
  });
  it("rejects occupied cells and same-command overlap", () => {
    expect(() =>
      validatePlacement(arena, single, [{ x: 0, y: 0, color: "B" }], 1),
    ).toThrow(/one node/);
    expect(() =>
      validatePlacement(
        arena,
        [],
        [
          { x: 0, y: 0, color: "A" },
          { x: 0, y: 0, color: "B" },
        ],
        2,
      ),
    ).toThrow(/one node/);
  });
  it("rejects a third node of a color and unknown colors", () => {
    expect(() =>
      validatePlacement(
        arena,
        [...single, { x: 1, y: 0, color: "A" }],
        [{ x: 2, y: 0, color: "A" }],
        1,
      ),
    ).toThrow(/Both A/);
    expect(() =>
      validatePlacement(arena, [], [{ x: 0, y: 0, color: "#ff0000" }], 1),
    ).toThrow(/predefined/);
  });
  it("allows structurally legal impossible positions for the challenge mechanic", () => {
    const tiny = {
      name: "Tiny",
      width: 3,
      height: 1,
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
      ],
      pieces: [],
    };
    expect(() => validatePlacement(tiny, [], single, 1)).not.toThrow();
  });
});

describe("proof validation", () => {
  const arena = createSquareArena(9);
  it("accepts six-cell proof with a supplied missing partner", () => {
    expect(() => validateProof(arena, single, validProof())).not.toThrow();
  });
  it("accepts reverse paths between existing paired nodes", () => {
    const proof = validProof();
    proof.partners = [];
    proof.paths[0]!.cells.reverse();
    expect(() =>
      validateProof(arena, [...single, { x: 5, y: 0, color: "A" }], proof),
    ).not.toThrow();
  });
  it("rejects missing paths and missing partners", () => {
    expect(() =>
      validateProof(arena, single, { partners: [], paths: [] }),
    ).toThrow(/every color/);
    const proof = validProof();
    proof.partners = [];
    expect(() => validateProof(arena, single, proof)).toThrow(/missing A/);
  });
  it("rejects short paths including endpoints", () => {
    const proof = validProof();
    proof.partners[0]!.x = 4;
    proof.paths[0]!.cells.pop();
    expect(() => validateProof(arena, single, proof)).toThrow(/six/);
  });
  it("rejects diagonal moves, jumps and wrong endpoints", () => {
    const proof = validProof();
    proof.paths[0]!.cells[1] = { x: 1, y: 1 };
    expect(() => validateProof(arena, single, proof)).toThrow(
      /horizontally or vertically/,
    );
    proof.paths[0]!.cells = line(1);
    expect(() => validateProof(arena, single, proof)).toThrow(/matching nodes/);
  });
  it("rejects paths through holes and repeated cells", () => {
    const proof = validProof();
    const holed = createSquareArena(9);
    holed.cells = holed.cells.filter((cell) => cell.x !== 3 || cell.y !== 0);
    expect(() => validateProof(holed, single, proof)).toThrow(/playable map/);
    proof.paths[0]!.cells.splice(3, 0, { x: 1, y: 0 });
    expect(() => validateProof(arena, single, proof)).toThrow();
  });
  it("rejects extra partners and duplicate paths", () => {
    const proof = validProof();
    proof.partners.push({ x: 2, y: 2, color: "B" });
    expect(() => validateProof(arena, single, proof)).toThrow(
      /already on the board/,
    );
    const duplicate = validProof();
    duplicate.paths.push(structuredClone(duplicate.paths[0]!));
    expect(() => validateProof(arena, single, duplicate)).toThrow(/one path/);
  });
  it("rejects using another node as a transit cell", () => {
    const pieces = [...single, { x: 3, y: 0, color: "B" }];
    const proof = validProof();
    proof.partners.push({ x: 8, y: 0, color: "B" });
    proof.paths.push({
      color: "B",
      cells: Array.from({ length: 6 }, (_, i) => ({ x: 3 + i, y: 0 })),
    });
    expect(() => validateProof(arena, pieces, proof)).toThrow(/another color/);
  });
  it("accepts multiple disjoint paths without requiring every empty cell to be filled", () => {
    const proof = validProof();
    proof.partners.push({ x: 5, y: 1, color: "B" });
    proof.paths.push({ color: "B", cells: line(1) });
    expect(() =>
      validateProof(arena, [...single, { x: 0, y: 1, color: "B" }], proof),
    ).not.toThrow();
  });
  it("rejects intersections between otherwise continuous paths", () => {
    const pieces: Piece[] = [
      { x: 0, y: 2, color: "A" },
      { x: 5, y: 2, color: "A" },
      { x: 2, y: 0, color: "B" },
      { x: 2, y: 5, color: "B" },
    ];
    const crossing: Proof = {
      partners: [],
      paths: [
        { color: "A", cells: line(2) },
        {
          color: "B",
          cells: Array.from({ length: 6 }, (_, y) => ({ x: 2, y })),
        },
      ],
    };
    expect(() => validateProof(arena, pieces, crossing)).toThrow(
      /share or repeat/,
    );
  });
});

describe("wire input schemas", () => {
  it("rejects extra trusted fields, unknown actions and invalid revisions", () => {
    expect(
      commandSchema.safeParse({
        commandId: "x",
        expectedRevision: 0,
        action: { type: "forfeit", winnerId: "me" },
      }).success,
    ).toBe(false);
    expect(
      commandSchema.safeParse({
        commandId: "x",
        expectedRevision: -1,
        action: { type: "forfeit" },
      }).success,
    ).toBe(false);
    expect(
      commandSchema.safeParse({
        commandId: "x",
        expectedRevision: 0,
        action: { type: "win" },
      }).success,
    ).toBe(false);
  });
});

// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { createRoomState, type RoomState } from "@byaidan/sdk/room";
import { createSquareArena } from "@byaidan/sdk/board";
import { useArenaEditor } from "./useArenaEditor";
import { usePlacement } from "./usePlacement";
import { useProof } from "./useProof";

function game(): RoomState {
  const state = createRoomState("room", "ABCDEF", {
    id: "p1",
    name: "One",
    seat: 0,
    ready: true,
    eliminated: false,
  });
  state.arena = createSquareArena(9);
  state.phase = "playing";
  state.currentPlayerId = "p1";
  return state;
}

describe("arena editor", () => {
  it("starts with a 16×16 shape-only map", () => {
    const editor = useArenaEditor(() => 2);
    expect(editor.arena.value.width).toBe(16);
    expect(editor.arena.value.height).toBe(16);
    expect(editor.arena.value.cells).toHaveLength(256);
    expect(editor.arena.value.pieces).toEqual([]);
    editor.resize(17);
    expect(editor.arena.value.width).toBe(17);
  });
  it("locks add/remove to stroke start, deduplicates retracing, and undoes one whole stroke", () => {
    const editor = useArenaEditor(() => 2);
    editor.beginShapeStroke({ x: 0, y: 0 });
    editor.moveShapeStroke({ x: 1, y: 0 });
    editor.moveShapeStroke({ x: 0, y: 0 });
    editor.endShapeStroke();
    expect(
      editor.arena.value.cells.some((cell) => cell.x === 0 && cell.y === 0),
    ).toBe(false);
    expect(
      editor.arena.value.cells.some((cell) => cell.x === 1 && cell.y === 0),
    ).toBe(false);
    expect(editor.canUndo.value).toBe(true);
    editor.undoShapeStroke();
    expect(editor.arena.value.cells).toHaveLength(256);
    expect(editor.canUndo.value).toBe(false);
  });
  it("adds cells from a hole and rolls back a cancelled stroke", () => {
    const editor = useArenaEditor(() => 2);
    editor.click({ x: 2, y: 2 });
    editor.beginShapeStroke({ x: 2, y: 2 });
    editor.moveShapeStroke({ x: 2, y: 3 });
    editor.cancelShapeStroke();
    expect(
      editor.arena.value.cells.some((cell) => cell.x === 2 && cell.y === 2),
    ).toBe(false);
    expect(
      editor.arena.value.cells.some((cell) => cell.x === 2 && cell.y === 3),
    ).toBe(true);
  });
  it("migrates legacy saved drafts by clearing pieces and ignores oversized drafts", () => {
    const key = "arena-draft-migration";
    const old = {
      ...createSquareArena(9),
      pieces: [{ x: 0, y: 0, color: "A" }],
    };
    localStorage.setItem(key, JSON.stringify(old));
    const migrated = useArenaEditor(() => 2, key);
    expect(migrated.arena.value.width).toBe(9);
    expect(migrated.arena.value.pieces).toEqual([]);
    expect(migrated.migrationNotice.value).toBe("");
    expect(JSON.parse(localStorage.getItem(key)!).pieces).toEqual(old.pieces);
    localStorage.setItem(key, JSON.stringify(createSquareArena(24)));
    const ignored = useArenaEditor(() => 2, key, () => ({ min: 4, max: 16 }));
    expect(ignored.arena.value.width).toBe(16);
    expect(ignored.migrationNotice.value).toContain("outside this room");
    expect(JSON.parse(localStorage.getItem(key)!).width).toBe(24);
  });
  it("permits small custom boards while validating the opening-cycle capacity", () => {
    const editor = useArenaEditor(() => 2);
    editor.resize(3);
    expect(editor.validate()).toBe(true);
    editor.arena.value.cells = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ];
    expect(editor.validate()).toBe(false);
  });
});

describe("placement drafts", () => {
  it("places exactly one piece in the opening turn", () => {
    const placement = usePlacement(ref(game()));
    placement.click({ x: 0, y: 0 });
    placement.click({ x: 1, y: 0 });
    expect(placement.draft.value).toHaveLength(1);
    expect(placement.validate()).toBe(true);
  });
  it("rejects a same-color second piece and permits a different color", () => {
    const state = game();
    state.turnNumber = 1;
    const placement = usePlacement(ref(state));
    placement.click({ x: 0, y: 0 });
    placement.click({ x: 1, y: 0 });
    expect(placement.draft.value).toHaveLength(1);
    expect(placement.error.value).toContain("different color");
    placement.color.value = "B";
    placement.click({ x: 1, y: 0 });
    expect(placement.validate()).toBe(true);
  });
  it("clears stale draft pieces when a new turn arrives", async () => {
    const room = ref(game());
    const placement = usePlacement(room);
    placement.click({ x: 0, y: 0 });
    room.value.turnNumber = 1;
    await nextTick();
    expect(placement.draft.value).toHaveLength(0);
  });
  it("validates map membership using shared rules at commit time", () => {
    const placement = usePlacement(ref(game()));
    placement.click({ x: 40, y: 40 });
    expect(placement.validate()).toBe(false);
  });
  it("drops only one token on a playable cell and leaves invalid drops unchanged", () => {
    const placement = usePlacement(ref(game()));
    placement.dropToken("C", { x: 2, y: 2 });
    expect(placement.draft.value).toEqual([{ x: 2, y: 2, color: "C" }]);
    placement.dropToken("D", { x: 2, y: 2 });
    expect(placement.draft.value).toHaveLength(1);
    placement.dropToken("D", null);
    expect(placement.draft.value).toHaveLength(1);
    expect(placement.error.value).toContain("playable tile");
  });
});

describe("proof drafts", () => {
  it("selects the first represented color when A is absent", () => {
    const state = game();
    state.pieces = [{ x: 0, y: 0, color: "P" }];
    const proof = useProof(ref(state));
    expect(proof.color.value).toBe("P");
    proof.click({ x: 0, y: 0 });
    expect(proof.draft.value.paths[0]?.color).toBe("P");
  });
  it("requires paths to start at their selected color endpoint and continue orthogonally", () => {
    const state = game();
    state.pieces = [{ x: 0, y: 0, color: "A" }];
    const proof = useProof(ref(state));
    proof.beginPathStroke({ x: 1, y: 0 });
    expect(proof.error.value).toContain("Start");
    proof.click({ x: 0, y: 0 });
    proof.beginPathStroke({ x: 0, y: 0 });
    proof.movePathStroke({ x: 1, y: 1 });
    expect(proof.error.value).toContain("neighboring");
    expect(proof.draft.value.paths[0]?.cells).toHaveLength(1);
  });
  it("resumes a trail without placing or changing the selected partner", () => {
    const state = game();
    state.pieces = [
      { x: 0, y: 0, color: "A" },
      { x: 0, y: 1, color: "B" },
    ];
    const proof = useProof(ref(state));
    proof.color.value = "B";
    proof.beginPathStroke({ x: 0, y: 0 });
    proof.movePathStroke({ x: 1, y: 0 });
    proof.movePathStroke({ x: 2, y: 0 });
    proof.endPathStroke();
    proof.click({ x: 1, y: 0 });
    expect(proof.draft.value.paths[0]?.cells).toHaveLength(2);
    proof.dropPartner("B", { x: 1, y: 0 });
    expect(proof.draft.value.partners).toHaveLength(0);
    proof.click({ x: 5, y: 1 });
    expect(proof.draft.value.partners).toEqual([{ x: 5, y: 1, color: "B" }]);
    proof.beginPathStroke({ x: 5, y: 1 });
    proof.movePathStroke({ x: 4, y: 1 });
    proof.endPathStroke();
    proof.click({ x: 5, y: 1 });
    expect(proof.draft.value.partners).toHaveLength(1);
  });
  it("places a missing partner then validates a six-cell proof", () => {
    const state = game();
    state.pieces = [{ x: 0, y: 0, color: "A" }];
    const proof = useProof(ref(state));
    proof.click({ x: 5, y: 0 });
    for (let x = 0; x < 6; x++) proof.click({ x, y: 0 });
    expect(proof.validate()).toBe(true);
  });
  it("starts a drag from either endpoint, backtracks, and cancels to the saved proof", () => {
    const state = game();
    state.phase = "proof";
    state.challenge = { challengerId: "p2", defenderId: "p1" };
    state.pieces = [
      { x: 0, y: 0, color: "A" },
      { x: 8, y: 8, color: "A" },
    ];
    state.proof = {
      partners: [],
      paths: [
        {
          color: "A",
          cells: [
            { x: 8, y: 8 },
            { x: 7, y: 8 },
          ],
        },
      ],
    };
    const proof = useProof(ref(state));
    proof.beginPathStroke({ x: 0, y: 0 });
    expect(proof.color.value).toBe("A");
    proof.movePathStroke({ x: 1, y: 0 });
    proof.movePathStroke({ x: 2, y: 0 });
    proof.movePathStroke({ x: 1, y: 0 });
    expect(proof.draft.value.paths[0]?.cells).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    proof.cancelPathStroke();
    expect(proof.draft.value.paths[0]?.cells).toEqual([
      { x: 8, y: 8 },
      { x: 7, y: 8 },
    ]);
    expect(proof.dirty.value).toBe(false);
  });
  it("resumes a path by color, rolls back cancellation and snaps on release", () => {
    const state = game();
    state.pieces = [
      { x: 0, y: 0, color: "A" },
      { x: 5, y: 0, color: "A" },
      { x: 0, y: 1, color: "B" },
    ];
    const proof = useProof(ref(state));
    const row = (x: number) => ({ x, y: 0 });
    proof.beginPathStroke(row(0));
    for (const x of [1, 2, 3]) proof.movePathStroke(row(x));
    proof.endPathStroke();
    proof.color.value = "B";
    proof.beginPathStroke(row(1));
    expect(proof.color.value).toBe("B");
    expect(proof.draft.value.paths[0]?.cells).toHaveLength(2);
    proof.cancelPathStroke();
    expect(proof.draft.value.paths[0]?.cells).toHaveLength(4);
    proof.beginPathStroke(row(3));
    proof.movePathStroke(row(4));
    expect(proof.draft.value.paths[0]?.cells).toHaveLength(5);
    proof.endPathStroke();
    expect(proof.draft.value.paths[0]?.cells).toEqual([0, 1, 2, 3, 4, 5].map(row));
  });
  it("removes a whole crossed path and blocks another color endpoint", () => {
    const state = game();
    state.phase = "proof";
    state.challenge = { challengerId: "p2", defenderId: "p1" };
    state.pieces = [
      { x: 0, y: 2, color: "A" },
      { x: 8, y: 8, color: "A" },
      { x: 2, y: 0, color: "B" },
      { x: 2, y: 4, color: "B" },
    ];
    state.proof = {
      partners: [],
      paths: [
        {
          color: "B",
          cells: [
            { x: 2, y: 0 },
            { x: 2, y: 1 },
            { x: 2, y: 2 },
            { x: 2, y: 3 },
            { x: 2, y: 4 },
          ],
        },
      ],
    };
    const proof = useProof(ref(state));
    proof.beginPathStroke({ x: 0, y: 2 });
    proof.movePathStroke({ x: 1, y: 2 });
    proof.movePathStroke({ x: 2, y: 2 });
    expect(proof.draft.value.paths.map((path) => path.color)).toEqual(["A"]);
    expect(proof.draft.value.paths[0]?.cells.at(-1)).toEqual({ x: 2, y: 2 });
    proof.movePathStroke({ x: 1, y: 2 });
    expect(proof.draft.value.paths.map((path) => path.color)).toContain("B");
    proof.movePathStroke({ x: 2, y: 2 });
    proof.movePathStroke({ x: 2, y: 3 });
    proof.movePathStroke({ x: 2, y: 4 });
    expect(proof.error.value).toContain("another color");
    expect(proof.draft.value.paths.map((path) => path.color)).toEqual(["A"]);
    expect(proof.draft.value.paths[0]?.cells.at(-1)).toEqual({ x: 2, y: 3 });
  });
});

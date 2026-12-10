import { computed, ref, watch } from "vue";
import {
  arenaSchema,
  createSquareArena,
  validateArenaSubmission,
  type Arena,
  type Cell,
} from "@color-link/shared";

type Stroke = {
  operation: "add" | "remove";
  visited: Set<string>;
  before: Map<string, boolean>;
};
const cellKey = (cell: Cell) => `${cell.x},${cell.y}`;

export function useArenaEditor(playerCount: () => number, storageKey?: string, sizeRange: () => { min: number; max: number } = () => ({ min: 1, max: 64 })) {
  const initialSize = Math.max(sizeRange().min, Math.min(16, sizeRange().max));
  const arena = ref<Arena>(createSquareArena(initialSize, "My arena"));
  const migrationNotice = ref("");
  const shapeStorageKey = storageKey ? `${storageKey}.shape-v2` : undefined;
  if (storageKey) {
    try {
      const versionedValue = localStorage.getItem(shapeStorageKey!);
      const oldValue =
        versionedValue === null ? localStorage.getItem(storageKey) : null;
      const parsed = arenaSchema.safeParse(
        JSON.parse(versionedValue ?? oldValue ?? "null"),
      );
      if (
        parsed.success &&
        parsed.data.width >= sizeRange().min && parsed.data.height >= sizeRange().min &&
        parsed.data.width <= sizeRange().max && parsed.data.height <= sizeRange().max
      ) {
        // Versioned drafts contain shape only. Migrate old local drafts by
        // retaining their shape and dropping only obsolete starting pieces.
        arena.value = { ...parsed.data, pieces: [] };
      } else if (
        parsed.success &&
        (parsed.data.width < sizeRange().min || parsed.data.height < sizeRange().min || parsed.data.width > sizeRange().max || parsed.data.height > sizeRange().max)
      ) {
        migrationNotice.value =
          "Your saved arena is outside this room's size range and was left untouched. A new draft is ready.";
      } else if (oldValue !== null) {
        migrationNotice.value =
          "An older arena draft could not be loaded. A new draft is ready.";
      }
    } catch {
      migrationNotice.value =
        "Saved drafts are unavailable. A new draft is ready.";
    }
    watch(
      arena,
      (value) => {
        try {
          localStorage.setItem(
            shapeStorageKey!,
            JSON.stringify({ ...value, pieces: [] }),
          );
        } catch {
          /* Editing still works with storage disabled. */
        }
      },
      { deep: true },
    );
  }

  const error = ref("");
  const canUndo = ref(false);
  const activeCells = computed(() => new Set(arena.value.cells.map(cellKey)));
  let activeStroke: Stroke | null = null;
  let previousStroke: Map<string, boolean> | null = null;

  function resize(size: number) {
    if (!Number.isInteger(size) || size < sizeRange().min || size > sizeRange().max) return;
    arena.value = createSquareArena(size, arena.value.name);
    error.value = "";
    activeStroke = null;
    previousStroke = null;
    canUndo.value = false;
  }
  function saveBefore(cell: Cell) {
    const key = cellKey(cell);
    if (!activeStroke!.before.has(key))
      activeStroke!.before.set(key, activeCells.value.has(key));
  }
  function applyStrokeCell(cell: Cell) {
    if (
      !activeStroke ||
      cell.x < 0 ||
      cell.y < 0 ||
      cell.x >= arena.value.width ||
      cell.y >= arena.value.height
    )
      return;
    const key = cellKey(cell);
    if (activeStroke.visited.has(key)) return;
    activeStroke.visited.add(key);
    saveBefore(cell);
    if (activeStroke.operation === "add") {
      if (!activeCells.value.has(key)) arena.value.cells.push({ ...cell });
    } else {
      arena.value.cells = arena.value.cells.filter(
        (other) => cellKey(other) !== key,
      );
    }
    arena.value.pieces = [];
  }
  function beginShapeStroke(cell: Cell) {
    error.value = "";
    const key = cellKey(cell);
    activeStroke = {
      operation: activeCells.value.has(key) ? "remove" : "add",
      visited: new Set(),
      before: new Map(),
    };
    applyStrokeCell(cell);
  }
  function moveShapeStroke(cell: Cell) {
    applyStrokeCell(cell);
  }
  function endShapeStroke() {
    if (!activeStroke) return;
    previousStroke = activeStroke.before.size
      ? new Map(activeStroke.before)
      : null;
    canUndo.value = previousStroke !== null;
    activeStroke = null;
    validate();
  }
  function restoreStroke(before: Map<string, boolean>) {
    for (const [key, wasActive] of before) {
      const [x, y] = key.split(",").map(Number);
      const cell = { x: x!, y: y! };
      if (wasActive && !activeCells.value.has(key))
        arena.value.cells.push(cell);
      else if (!wasActive && activeCells.value.has(key))
        arena.value.cells = arena.value.cells.filter(
          (other) => cellKey(other) !== key,
        );
    }
    arena.value.pieces = [];
  }
  function cancelShapeStroke() {
    if (activeStroke) restoreStroke(activeStroke.before);
    activeStroke = null;
    error.value = "";
  }
  function undoShapeStroke() {
    if (!previousStroke) return;
    restoreStroke(previousStroke);
    previousStroke = null;
    canUndo.value = false;
    error.value = "";
    validate();
  }
  function click(cell: Cell) {
    beginShapeStroke(cell);
    endShapeStroke();
  }
  function validate(): boolean {
    try {
      validateArenaSubmission({ ...arena.value, pieces: [] }, playerCount(), sizeRange());
      error.value = "";
      return true;
    } catch (cause) {
      error.value =
        cause instanceof Error ? cause.message : "Check your arena.";
      return false;
    }
  }
  return {
    arena,
    error,
    migrationNotice,
    activeCells,
    canUndo,
    resize,
    click,
    beginShapeStroke,
    moveShapeStroke,
    endShapeStroke,
    cancelShapeStroke,
    undoShapeStroke,
    validate,
  };
}

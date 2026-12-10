import { computed, ref, watch, type Ref } from "vue";
import {
  isCellOnBoard,
  validateProof,
  type Cell,
  type Piece,
  type Proof,
  type RoomState,
} from "@color-link/shared";

const copy = (proof: Proof): Proof =>
  JSON.parse(JSON.stringify(proof)) as Proof;
export function useProof(room: Ref<RoomState | null>) {
  const draft = ref<Proof>({ partners: [], paths: [] });
  const color = ref("A");
  const mode = ref<"path" | "partner">("path");
  const error = ref("");
  const dirty = ref(false);
  let activePathStroke: {
    color: string;
    snapshot: Proof;
    wasDirty: boolean;
  } | null = null;
  watch(
    () => room.value?.challenge?.defenderId,
    () => {
      draft.value = copy(room.value?.proof ?? { partners: [], paths: [] });
      dirty.value = false;
      error.value = "";
    },
    { immediate: true },
  );
  watch(
    () => room.value?.proof,
    (proof) => {
      if (proof && !dirty.value) draft.value = copy(proof);
    },
  );
  const pieces = computed(() => [
    ...(room.value?.pieces ?? []),
    ...draft.value.partners,
  ]);
  const represented = computed(() => [
    ...new Set((room.value?.pieces ?? []).map((piece) => piece.color)),
  ]);
  watch(
    represented,
    (colors) => {
      if (!colors.includes(color.value)) color.value = colors[0] ?? "A";
    },
    { immediate: true },
  );
  const counts = computed(() =>
    Object.fromEntries(
      pieces.value.map((piece) => [
        piece.color,
        pieces.value.filter((other) => other.color === piece.color).length,
      ]),
    ),
  );
  function sameCell(a: Cell, b: Cell) {
    return a.x === b.x && a.y === b.y;
  }
  function extendPath(pathColor: string, cell: Cell, undoLastOnClick = false) {
    if (!room.value?.arena || !isCellOnBoard(room.value.arena, cell)) {
      error.value = "Stay on a playable tile.";
      return false;
    }
    let path = draft.value.paths.find(
      (candidate) => candidate.color === pathColor,
    );
    if (!path) {
      path = { color: pathColor, cells: [] };
      draft.value.paths.push(path);
    }
    const previous = path.cells.at(-1);
    if (!previous) {
      if (
        !pieces.value.some(
          (piece) => piece.color === pathColor && sameCell(piece, cell),
        )
      ) {
        error.value = "Start the path on one of this color’s endpoints.";
        return false;
      }
      path.cells.push({ ...cell });
      dirty.value = true;
      return true;
    }
    if (sameCell(previous, cell)) {
      if (undoLastOnClick) {
        path.cells.pop();
        dirty.value = true;
      }
      return true;
    }
    if (path.cells.length > 1 && sameCell(path.cells.at(-2)!, cell)) {
      path.cells.pop();
      dirty.value = true;
      return true;
    }
    if (Math.abs(previous.x - cell.x) + Math.abs(previous.y - cell.y) !== 1) {
      error.value = "Continue into a neighboring tile.";
      return false;
    }
    if (
      pieces.value.some(
        (piece) => piece.color !== pathColor && sameCell(piece, cell),
      )
    ) {
      error.value = "A path cannot pass through another color’s endpoint.";
      return false;
    }
    if (path.cells.some((other) => sameCell(other, cell))) {
      error.value = "A path cannot revisit a tile.";
      return false;
    }
    const crossing = draft.value.paths.find(
      (candidate) =>
        candidate.color !== pathColor &&
        candidate.cells.some((other) => sameCell(other, cell)),
    );
    if (crossing)
      draft.value.paths = draft.value.paths.filter(
        (candidate) => candidate.color !== crossing.color,
      );
    path.cells.push({ ...cell });
    dirty.value = true;
    return true;
  }
  function beginPathStroke(cell: Cell) {
    error.value = "";
    const endpoint = pieces.value.find((piece) => sameCell(piece, cell));
    if (!endpoint) {
      error.value = "Start on either endpoint of a color.";
      return;
    }
    const snapshot = copy(draft.value);
    const wasDirty = dirty.value;
    color.value = endpoint.color;
    draft.value.paths = draft.value.paths.filter(
      (path) => path.color !== endpoint.color,
    );
    draft.value.paths.push({ color: endpoint.color, cells: [{ ...cell }] });
    dirty.value = true;
    activePathStroke = { color: endpoint.color, snapshot, wasDirty };
  }
  function movePathStroke(cell: Cell) {
    if (!activePathStroke) return;
    error.value = "";
    extendPath(activePathStroke.color, cell);
    const current = draft.value.paths.find(
      (path) => path.color === activePathStroke!.color,
    );
    for (const oldPath of activePathStroke.snapshot.paths) {
      if (
        oldPath.color === activePathStroke.color ||
        draft.value.paths.some((path) => path.color === oldPath.color)
      )
        continue;
      if (
        !oldPath.cells.some((oldCell) =>
          current?.cells.some((newCell) => sameCell(oldCell, newCell)),
        )
      ) {
        draft.value.paths.push(
          copy({ partners: [], paths: [oldPath] }).paths[0]!,
        );
      }
    }
  }
  function endPathStroke() {
    activePathStroke = null;
  }
  function cancelPathStroke() {
    if (!activePathStroke) return;
    draft.value = activePathStroke.snapshot;
    dirty.value = activePathStroke.wasDirty;
    activePathStroke = null;
    error.value = "";
  }
  function click(cell: Cell) {
    error.value = "";
    if (mode.value === "partner") {
      const same = (piece: Piece) => piece.x === cell.x && piece.y === cell.y;
      const index = draft.value.partners.findIndex(same);
      if (index >= 0) {
        draft.value.partners.splice(index, 1);
        dirty.value = true;
        return;
      }
      if (!represented.value.includes(color.value)) {
        error.value = "Only colors already on the board need partners.";
        return;
      }
      if (!room.value?.arena || !isCellOnBoard(room.value.arena, cell)) {
        error.value = "Choose a playable tile.";
        return;
      }
      if (pieces.value.some(same)) {
        error.value = "That tile already has a piece.";
        return;
      }
      if ((counts.value[color.value] ?? 0) >= 2) {
        error.value = "That color already has both endpoints.";
        return;
      }
      draft.value.partners.push({ ...cell, color: color.value });
      dirty.value = true;
      return;
    }
    if (!represented.value.includes(color.value)) {
      error.value = "Choose a color already on the board.";
      return;
    }
    extendPath(color.value, cell, true);
  }
  function dropPartner(tokenColor: string, cell: Cell | null) {
    error.value = "";
    if (mode.value !== "partner") {
      error.value = "Choose Place partner before dropping a token.";
      return;
    }
    if (!cell || !room.value?.arena || !isCellOnBoard(room.value.arena, cell)) {
      error.value = "Drop the token on a playable tile.";
      return;
    }
    if (!represented.value.includes(tokenColor)) {
      error.value = "Only colors already on the board need partners.";
      return;
    }
    const same = (piece: Piece) => piece.x === cell.x && piece.y === cell.y;
    if (pieces.value.some(same)) {
      error.value = "That tile already has a piece.";
      return;
    }
    if ((counts.value[tokenColor] ?? 0) >= 2) {
      error.value = "That color already has both endpoints.";
      return;
    }
    color.value = tokenColor;
    draft.value.partners.push({ ...cell, color: tokenColor });
    dirty.value = true;
  }
  function clearColor() {
    draft.value.paths = draft.value.paths.filter(
      (path) => path.color !== color.value,
    );
    dirty.value = true;
    error.value = "";
  }
  function reset() {
    draft.value = { partners: [], paths: [] };
    activePathStroke = null;
    dirty.value = true;
    error.value = "";
  }
  function validate(): boolean {
    if (!room.value?.arena) return false;
    try {
      validateProof(room.value.arena, room.value.pieces, draft.value);
      error.value = "";
      return true;
    } catch (cause) {
      error.value =
        cause instanceof Error ? cause.message : "Check your proof.";
      return false;
    }
  }
  return {
    draft,
    color,
    mode,
    error,
    dirty,
    pieces,
    represented,
    counts,
    click,
    beginPathStroke,
    movePathStroke,
    endPathStroke,
    cancelPathStroke,
    dropPartner,
    clearColor,
    reset,
    validate,
  };
}

import type { Proof } from "../proof";
import { validateProof } from "../proof";
import { computed, ref, watch, type Ref } from "vue";
import { adjacent, isCellOnBoard, MIN_PATH_CELLS, type Cell } from "@byaidan/sdk/board";
import { type RoomState } from "../room";

const copy = (proof: Proof): Proof =>
  JSON.parse(JSON.stringify(proof)) as Proof;
export function useProof(room: Ref<RoomState | null>) {
  const draft = ref<Proof>({ partners: [], paths: [] });
  const color = ref("A");
  let selectedPath: string | undefined;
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
  function extendPath(pathColor: string, cell: Cell) {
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
    if (sameCell(previous, cell)) return true;
    if (path.cells.length > 1 && sameCell(path.cells.at(-2)!, cell)) {
      path.cells.pop();
      dirty.value = true;
      return true;
    }
    // Once connected, allow backtracking but ignore overshoot.
    if (
      path.cells.length > 1 &&
      pieces.value.some((piece) => piece.color === pathColor && sameCell(piece, previous))
    ) return false;
    if (!adjacent(previous, cell, room.value?.arena?.tile)) {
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
    const existing = draft.value.paths.find((path) =>
      path.cells.some((other) => sameCell(other, cell)),
    );
    const pathColor = endpoint?.color ?? existing?.color;
    if (!pathColor) {
      error.value = "Start on an endpoint or an existing path.";
      return;
    }
    activePathStroke = {
      color: pathColor,
      snapshot: copy(draft.value),
      wasDirty: dirty.value,
    };
    selectedPath = pathColor;
    if (!endpoint && existing) {
      const index = existing.cells.findIndex((other) => sameCell(other, cell));
      existing.cells.splice(index + 1);
    } else {
      draft.value.paths = draft.value.paths.filter((path) => path.color !== pathColor);
      draft.value.paths.push({ color: pathColor, cells: [{ ...cell }] });
    }
    dirty.value = true;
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
  function snapToPartner(pathColor: string) {
    const path = draft.value.paths.find((item) => item.color === pathColor);
    if (!path || path.cells.length + 1 < MIN_PATH_CELLS) return;
    const tip = path.cells.at(-1)!;
    const partner = pieces.value.find((piece) =>
      piece.color === pathColor &&
      !sameCell(piece, path.cells[0]!) &&
      adjacent(piece, tip, room.value?.arena?.tile),
    );
    if (partner) extendPath(pathColor, { x: partner.x, y: partner.y });
  }
  function endPathStroke() {
    if (activePathStroke && !error.value) snapToPartner(activePathStroke.color);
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
    const hit = draft.value.paths.find((path) =>
      path.cells.some((other) => sameCell(other, cell)),
    );
    const endpoint = pieces.value.find((piece) => sameCell(piece, cell));
    if (hit) {
      selectedPath = hit.color;
      if (!sameCell(hit.cells.at(-1)!, cell)) {
        beginPathStroke(cell);
        endPathStroke();
      }
      return;
    }
    const partner = draft.value.partners.findIndex((piece) => sameCell(piece, cell));
    if (partner >= 0 && selectedPath !== endpoint?.color) {
      draft.value.partners.splice(partner, 1);
      dirty.value = true;
      return;
    }
    if (!endpoint && counts.value[color.value] === 1) {
      dropPartner(color.value, cell);
      return;
    }
    if (endpoint && endpoint.color !== selectedPath) {
      beginPathStroke(cell);
      endPathStroke();
    } else if (!selectedPath) {
      error.value = "Start on an endpoint or an existing path.";
    } else if (extendPath(selectedPath, cell)) {
      snapToPartner(selectedPath);
    }
  }
  function dropPartner(tokenColor: string, cell: Cell | null) {
    error.value = "";
    if (!cell || !room.value?.arena || !isCellOnBoard(room.value.arena, cell)) {
      error.value = "Drop the token on a playable tile.";
      return;
    }
    if (!represented.value.includes(tokenColor)) {
      error.value = "Only colors already on the board need partners.";
      return;
    }
    const same = (piece: Cell) => piece.x === cell.x && piece.y === cell.y;
    if (draft.value.paths.some((path) => path.cells.some(same))) {
      error.value = "Choose a tile without a path.";
      return;
    }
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
  function reset() {
    selectedPath = undefined;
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
    reset,
    validate,
  };
}

import { computed, ref, watch, type Ref } from "vue";
import { isCellOnBoard, validatePlacement, type Cell, type Piece } from "@byaidan/sdk/board";
import { type RoomState } from "@byaidan/sdk/room";

export function usePlacement(room: Ref<RoomState | null>) {
  const color = ref("A");
  const draft = ref<Piece[]>([]);
  const error = ref("");
  const required = computed(() => (room.value?.turnNumber === 0 ? 1 : 2));
  const pieces = computed(() => [
    ...(room.value?.pieces ?? []),
    ...draft.value,
  ]);
  const counts = computed(() =>
    Object.fromEntries(
      pieces.value.map((piece) => [
        piece.color,
        pieces.value.filter((other) => other.color === piece.color).length,
      ]),
    ),
  );
  watch(
    () => [
      room.value?.phase,
      room.value?.turnNumber,
      room.value?.currentPlayerId,
    ],
    () => {
      draft.value = [];
      error.value = "";
    },
  );
  function click(cell: Cell) {
    error.value = "";
    if (!room.value?.arena || !isCellOnBoard(room.value.arena, cell)) {
      error.value = "Choose a playable tile.";
      return;
    }
    const index = draft.value.findIndex(
      (piece) => piece.x === cell.x && piece.y === cell.y,
    );
    if (index >= 0) {
      draft.value.splice(index, 1);
      return;
    }
    if (draft.value.length >= required.value) {
      error.value = "Your turn is full. Commit it or undo a piece.";
      return;
    }
    const next = [...draft.value, { ...cell, color: color.value }];
    // Validate the full required turn before commit; partial drafts still reject occupancy and repeated colors.
    if (
      pieces.value.some((piece) => piece.x === cell.x && piece.y === cell.y)
    ) {
      error.value = "That tile is occupied.";
      return;
    }
    if ((counts.value[color.value] ?? 0) >= 2) {
      error.value = "Both pieces of that color are already placed.";
      return;
    }
    if (draft.value.some((piece) => piece.color === color.value)) {
      error.value = "Choose a different color for the second piece.";
      return;
    }
    draft.value = next;
  }
  function dropToken(tokenColor: string, cell: Cell | null) {
    error.value = "";
    if (!cell || !room.value?.arena || !isCellOnBoard(room.value.arena, cell)) {
      error.value = "Drop the token on a playable tile.";
      return;
    }
    if (
      pieces.value.some((piece) => piece.x === cell.x && piece.y === cell.y)
    ) {
      error.value = "That tile is occupied.";
      return;
    }
    if (draft.value.length >= required.value) {
      error.value = "Your turn is full. Commit it or undo a piece.";
      return;
    }
    if ((counts.value[tokenColor] ?? 0) >= 2) {
      error.value = "Both pieces of that color are already placed.";
      return;
    }
    if (draft.value.some((piece) => piece.color === tokenColor)) {
      error.value = "Choose a different color for the second piece.";
      return;
    }
    color.value = tokenColor;
    draft.value.push({ ...cell, color: tokenColor });
  }
  function validate(): boolean {
    if (!room.value?.arena) return false;
    try {
      validatePlacement(
        room.value.arena,
        room.value.pieces,
        draft.value,
        required.value,
      );
      return true;
    } catch (cause) {
      error.value =
        cause instanceof Error ? cause.message : "Check the placement.";
      return false;
    }
  }
  function reset() {
    draft.value = [];
    error.value = "";
  }
  return {
    color,
    draft,
    error,
    required,
    pieces,
    counts,
    click,
    dropToken,
    validate,
    reset,
  };
}

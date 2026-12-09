import { computed, ref, watch, type Ref } from 'vue';
import { validateProof, type Cell, type Piece, type Proof, type RoomState } from '@color-link/shared';

const copy = (proof: Proof): Proof => JSON.parse(JSON.stringify(proof)) as Proof;
export function useProof(room: Ref<RoomState | null>) {
  const draft = ref<Proof>({ partners: [], paths: [] });
  const color = ref('A');
  const mode = ref<'path' | 'partner'>('path');
  const error = ref('');
  const dirty = ref(false);
  watch(() => room.value?.challenge?.defenderId, () => { draft.value = copy(room.value?.proof ?? { partners: [], paths: [] }); dirty.value = false; error.value = ''; }, { immediate: true });
  watch(() => room.value?.proof, proof => { if (proof && !dirty.value) draft.value = copy(proof); });
  const pieces = computed(() => [...(room.value?.pieces ?? []), ...draft.value.partners]);
  const represented = computed(() => [...new Set((room.value?.pieces ?? []).map(piece => piece.color))]);
  watch(represented, colors => { if (!colors.includes(color.value)) color.value = colors[0] ?? 'A'; }, { immediate: true });
  const counts = computed(() => Object.fromEntries(pieces.value.map(piece => [piece.color, pieces.value.filter(other => other.color === piece.color).length])));
  function click(cell: Cell) {
    error.value = '';
    dirty.value = true;
    if (mode.value === 'partner') {
      const same = (piece: Piece) => piece.x === cell.x && piece.y === cell.y;
      const index = draft.value.partners.findIndex(same);
      if (index >= 0) { draft.value.partners.splice(index, 1); return; }
      if (!represented.value.includes(color.value)) { error.value = 'Only colors already on the board need partners.'; return; }
      if (pieces.value.some(same)) { error.value = 'That tile already has a piece.'; return; }
      if ((counts.value[color.value] ?? 0) >= 2) { error.value = 'That color already has both endpoints.'; return; }
      draft.value.partners.push({ ...cell, color: color.value });
      return;
    }
    if (!represented.value.includes(color.value)) { error.value = 'Choose a color already on the board.'; return; }
    let path = draft.value.paths.find(path => path.color === color.value);
    if (!path) { path = { color: color.value, cells: [] }; draft.value.paths.push(path); }
    const previous = path.cells.at(-1);
    if (previous && previous.x === cell.x && previous.y === cell.y) { path.cells.pop(); return; }
    if (previous && Math.abs(previous.x - cell.x) + Math.abs(previous.y - cell.y) !== 1) { error.value = 'Continue into a neighboring tile. Click the last tile to undo.'; return; }
    if (path.cells.some(other => other.x === cell.x && other.y === cell.y)) { error.value = 'A path cannot revisit a tile.'; return; }
    if (!previous && !pieces.value.some(piece => piece.color === color.value && piece.x === cell.x && piece.y === cell.y)) { error.value = 'Start the path on an endpoint of the selected color.'; return; }
    path.cells.push(cell);
  }
  function clearColor() { draft.value.paths = draft.value.paths.filter(path => path.color !== color.value); dirty.value = true; error.value = ''; }
  function reset() { draft.value = { partners: [], paths: [] }; dirty.value = true; error.value = ''; }
  function validate(): boolean {
    if (!room.value?.arena) return false;
    try { validateProof(room.value.arena, room.value.pieces, draft.value); error.value = ''; return true; }
    catch (cause) { error.value = cause instanceof Error ? cause.message : 'Check your proof.'; return false; }
  }
  return { draft, color, mode, error, dirty, pieces, represented, counts, click, clearColor, reset, validate };
}

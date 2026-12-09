import { computed, ref, watch } from 'vue';
import { arenaSchema, createSquareArena, validateArena, type Cell, type Arena } from '@color-link/shared';

export function useArenaEditor(playerCount: () => number, storageKey?: string) {
  const arena = ref<Arena>(createSquareArena(32, 'My arena'));
  if (storageKey) {
    try { const saved = arenaSchema.safeParse(JSON.parse(localStorage.getItem(storageKey) ?? 'null')); if (saved.success) arena.value = saved.data; } catch { /* Invalid browser drafts are ignored. */ }
    watch(arena, value => { try { localStorage.setItem(storageKey, JSON.stringify(value)); } catch { /* Editing still works with storage disabled. */ } }, { deep: true });
  }
  const tool = ref<'shape' | 'piece' | 'erase'>('piece');
  const color = ref('A');
  const error = ref('');
  const counts = computed(() => Object.fromEntries(arena.value.pieces.map(piece => [piece.color, arena.value.pieces.filter(other => other.color === piece.color).length])));
  function resize(size: number) { arena.value = createSquareArena(size, arena.value.name); error.value = ''; }
  function click(cell: Cell) {
    error.value = '';
    const same = (other: Cell) => other.x === cell.x && other.y === cell.y;
    const index = arena.value.cells.findIndex(same);
    const pieceIndex = arena.value.pieces.findIndex(same);
    if (tool.value === 'shape') {
      if (index >= 0) { arena.value.cells.splice(index, 1); if (pieceIndex >= 0) arena.value.pieces.splice(pieceIndex, 1); }
      else arena.value.cells.push(cell);
    } else if (tool.value === 'erase') {
      if (pieceIndex >= 0) arena.value.pieces.splice(pieceIndex, 1);
    } else if (index >= 0) {
      if (pieceIndex >= 0) { arena.value.pieces.splice(pieceIndex, 1); return; }
      if ((counts.value[color.value] ?? 0) >= 2) { error.value = 'Each color has two pieces. Choose another color or erase a piece.'; return; }
      arena.value.pieces.push({ ...cell, color: color.value });
    }
  }
  function validate(): boolean {
    try { validateArena(arena.value, playerCount()); error.value = ''; return true; }
    catch (cause) { error.value = cause instanceof Error ? cause.message : 'Check your arena.'; return false; }
  }
  return { arena, tool, color, counts, error, resize, click, validate };
}

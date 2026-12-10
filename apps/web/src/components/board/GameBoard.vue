<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { PALETTE, type Arena, type Cell, type Piece } from '@color-link/shared';
import { cellAtPoint, orthogonalCellsBetween } from './pointer-geometry';
import { TOKEN_DRAG_START_EVENT, type TokenDragStartDetail } from '../../services/token-drag';

const props = withDefaults(defineProps<{
  arena: Arena;
  pieces?: Piece[];
  selected?: Cell[];
  paths?: { color: string; cells: Cell[] }[];
  interactive?: boolean;
  showInactive?: boolean;
  gestures?: boolean;
  allowInactiveGestures?: boolean;
  tokenDrops?: boolean;
}>(), { pieces: () => [], selected: () => [], paths: () => [], interactive: false, showInactive: false, gestures: false, allowInactiveGestures: false, tokenDrops: false });
const emit = defineEmits<{
  cell: [cell: Cell];
  'stroke-start': [cell: Cell];
  'stroke-move': [cell: Cell];
  'stroke-end': [cell: Cell | null];
  'stroke-cancel': [];
  'token-drop': [drop: { color: string; cell: Cell | null }];
}>();

const stage = ref<HTMLElement>();
const grid = ref<HTMLElement>();
const scrollBox = ref<HTMLElement>();
const cellSize = ref(32);
const tokenPreview = ref<{ color: string; cell: Cell | null } | null>(null);
let resizeObserver: ResizeObserver | undefined;
let fitFrame = 0;
let tokenPointerId: number | null = null;
let tokenDragColor = '';
let tokenDragOrigin = { x: 0, y: 0 };
let tokenDragMoved = false;
function fitBoard() {
  const box = scrollBox.value;
  if (!box) return;
  const style = getComputedStyle(box);
  const width = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 8;
  const height = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 8;
  if (width <= 0 || height <= 0) return;
  const nextSize = Math.min(48, width / props.arena.width, height / props.arena.height);
  if (Math.abs(cellSize.value - nextSize) > 0.25) {
    if (Math.abs(cellSize.value - nextSize) > 0.5) { cancelGesture(); clearTokenDrag(); }
    cellSize.value = nextSize;
  }
}
function scheduleFit() {
  if (fitFrame) cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(() => { fitFrame = 0; fitBoard(); });
}
let activePointer: number | null = null;
let previousCell: Cell | null = null;
const key = (cell: Cell) => `${cell.x},${cell.y}`;
const active = computed(() => new Set(props.arena.cells.map(key)));
const piecesByCell = computed(() => new Map(props.pieces.map(piece => [key(piece), piece])));
const selectedCells = computed(() => new Set(props.selected.map(key)));
const colors = new Map(PALETTE.map(color => [color.id, color.color]));
const cells = computed(() => Array.from({ length: props.arena.width * props.arena.height }, (_, index) => ({ x: index % props.arena.width, y: Math.floor(index / props.arena.width) })));

function targetCell(target: EventTarget | null): Cell | null {
  const button = target instanceof Element ? target.closest<HTMLElement>('[data-cell-x][data-cell-y]') : null;
  if (!button) return null;
  return { x: Number(button.dataset.cellX), y: Number(button.dataset.cellY) };
}
function pointCell(event: PointerEvent): Cell | null {
  const rect = grid.value?.getBoundingClientRect();
  if (rect) {
    const mapped = cellAtPoint(event.clientX, event.clientY, rect, props.arena.width, props.arena.height);
    if (mapped) return mapped;
  }
  return targetCell(event.target);
}
function canVisit(cell: Cell) {
  return cell.x >= 0 && cell.y >= 0 && cell.x < props.arena.width && cell.y < props.arena.height
    && (props.allowInactiveGestures || active.value.has(key(cell)));
}
function pointerDown(event: PointerEvent) {
  if (!props.interactive || !props.gestures || event.button !== 0 || event.isPrimary === false || activePointer !== null) return;
  const cell = pointCell(event);
  if (!cell || !canVisit(cell)) return;
  event.preventDefault();
  activePointer = event.pointerId;
  previousCell = cell;
  try { stage.value?.setPointerCapture(event.pointerId); } catch { /* Synthetic and older browser events may not support capture. */ }
  emit('stroke-start', cell);
}
function moveTo(event: PointerEvent) {
  const next = pointCell(event);
  if (!next || !previousCell) return;
  const segment = orthogonalCellsBetween(previousCell, next);
  for (const cell of segment) {
    if (!canVisit(cell)) break;
    emit('stroke-move', cell);
    previousCell = cell;
  }
}
function pointerMove(event: PointerEvent) {
  if (activePointer !== event.pointerId) return;
  const samples = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
  for (const sample of samples.length ? samples : [event]) moveTo(sample);
}
function finish(event: PointerEvent, cancelled = false) {
  if (activePointer !== event.pointerId) return;
  const releaseCell = cancelled ? null : pointCell(event);
  if (!cancelled) moveTo(event);
  activePointer = null;
  previousCell = null;
  try { if (stage.value?.hasPointerCapture(event.pointerId)) stage.value.releasePointerCapture(event.pointerId); } catch { /* Capture may already be released. */ }
  if (cancelled) emit('stroke-cancel');
  else emit('stroke-end', releaseCell);
}
function pointerUp(event: PointerEvent) { finish(event); }
function pointerCancel(event: PointerEvent) { finish(event, true); }
function lostCapture(event: PointerEvent) {
  if (activePointer !== event.pointerId) return;
  activePointer = null;
  previousCell = null;
  emit('stroke-cancel');
}
function cancelGesture() {
  if (activePointer === null) return;
  const pointerId = activePointer;
  activePointer = null;
  previousCell = null;
  try { if (stage.value?.hasPointerCapture(pointerId)) stage.value.releasePointerCapture(pointerId); } catch { /* Capture may already be released. */ }
  emit('stroke-cancel');
}
function cellClick(event: MouseEvent, cell: Cell) {
  if (!props.interactive || (props.gestures && event.detail !== 0)) return;
  emit('cell', cell);
}
function tokenPoint(event: PointerEvent): Cell | null {
  const rect = grid.value?.getBoundingClientRect();
  return rect ? cellAtPoint(event.clientX, event.clientY, rect, props.arena.width, props.arena.height) : null;
}
function beginTokenDrag(event: Event) {
  if (!props.tokenDrops || !props.interactive) return;
  const detail = (event as CustomEvent<TokenDragStartDetail>).detail;
  if (!detail?.color) return;
  tokenPointerId = detail.pointerId;
  tokenDragColor = detail.color;
  tokenDragOrigin = { x: detail.clientX, y: detail.clientY };
  tokenDragMoved = false;
  tokenPreview.value = null;
}
function moveTokenDrag(event: PointerEvent) {
  if (tokenPointerId !== event.pointerId) return;
  if (Math.hypot(event.clientX - tokenDragOrigin.x, event.clientY - tokenDragOrigin.y) < 5) return;
  tokenDragMoved = true;
  tokenPreview.value = { color: tokenDragColor, cell: tokenPoint(event) };
}
function endTokenDrag(event: PointerEvent) {
  if (tokenPointerId !== event.pointerId) return;
  if (Math.hypot(event.clientX - tokenDragOrigin.x, event.clientY - tokenDragOrigin.y) >= 5) tokenDragMoved = true;
  if (!tokenDragMoved) { clearTokenDrag(); return; }
  const cell = tokenPoint(event);
  const color = tokenDragColor;
  clearTokenDrag();
  emit('token-drop', { color, cell: cell && active.value.has(key(cell)) ? cell : null });
}
function cancelTokenDrag(event: PointerEvent) {
  if (tokenPointerId !== event.pointerId) return;
  clearTokenDrag();
}
function clearTokenDrag() {
  tokenPointerId = null;
  tokenDragColor = '';
  tokenDragMoved = false;
  tokenPreview.value = null;
}
onBeforeUnmount(() => {
  cancelGesture();
  resizeObserver?.disconnect();
  window.removeEventListener('resize', scheduleFit);
  if (fitFrame) cancelAnimationFrame(fitFrame);
  window.removeEventListener(TOKEN_DRAG_START_EVENT, beginTokenDrag);
  window.removeEventListener('pointermove', moveTokenDrag);
  window.removeEventListener('pointerup', endTokenDrag);
  window.removeEventListener('pointercancel', cancelTokenDrag);
});
onMounted(async () => {
  await nextTick();
  fitBoard();
  if (typeof ResizeObserver !== 'undefined' && scrollBox.value) {
    resizeObserver = new ResizeObserver(scheduleFit);
    resizeObserver.observe(scrollBox.value);
  }
  window.addEventListener('resize', scheduleFit);
  window.addEventListener(TOKEN_DRAG_START_EVENT, beginTokenDrag);
  window.addEventListener('pointermove', moveTokenDrag);
  window.addEventListener('pointerup', endTokenDrag);
  window.addEventListener('pointercancel', cancelTokenDrag);
});
watch(() => [props.arena.width, props.arena.height], async () => { cancelGesture(); clearTokenDrag(); await nextTick(); fitBoard(); });
watch(() => [props.interactive, props.tokenDrops], ([interactive, tokenDrops]) => {
  if (!interactive) cancelGesture();
  if (!interactive || !tokenDrops) clearTokenDrag();
});
</script>

<template>
  <div class="board-container">
    <div class="board-toolbar">
      <span class="muted">{{ arena.width }} × {{ arena.height }} <span aria-hidden="true">·</span> {{ arena.cells.length }} tiles</span>
    </div>
    <div ref="scrollBox" class="board-scroll">
      <div ref="stage" class="board-stage" :class="{ 'gesture-board': interactive && gestures }" :style="{ '--columns': arena.width, '--rows': arena.height, '--cell-size': `${cellSize}px` }" data-testid="board-stage" @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerUp" @pointercancel="pointerCancel" @lostpointercapture="lostCapture">
        <div ref="grid" class="checkerboard" role="group" aria-label="Arena board" data-testid="game-board-grid">
          <button v-for="cell in cells" :key="key(cell)" type="button" class="board-cell" :class="{ dark: (cell.x + cell.y) % 2 === 1, inactive: !active.has(key(cell)), selected: selectedCells.has(key(cell)), 'show-inactive': showInactive }" :disabled="!interactive || (!showInactive && !active.has(key(cell)) && !gestures)" :aria-label="`Cell ${cell.x + 1}, ${cell.y + 1}${piecesByCell.get(key(cell)) ? `, color ${piecesByCell.get(key(cell))!.color}` : ''}${!active.has(key(cell)) ? ', outside arena' : ''}`" :data-testid="`board-cell-${cell.x}-${cell.y}`" :data-cell-x="cell.x" :data-cell-y="cell.y" @click="cellClick($event, cell)">
            <span v-if="piecesByCell.has(key(cell))" class="board-piece" :data-color="piecesByCell.get(key(cell))!.color" :style="{ '--piece-color': colors.get(piecesByCell.get(key(cell))!.color) }" aria-hidden="true"></span>
            <span v-if="tokenPreview?.cell && key(tokenPreview.cell) === key(cell)" class="token-drop-preview" :class="{ invalid: !active.has(key(cell)) }" :style="{ '--piece-color': colors.get(tokenPreview.color) }" aria-hidden="true"></span>
            <span v-else-if="showInactive && !active.has(key(cell))" class="inactive-marker" aria-hidden="true">·</span>
          </button>
        </div>
        <svg class="path-overlay" :viewBox="`0 0 ${arena.width} ${arena.height}`" preserveAspectRatio="none" aria-label="Connection paths">
          <polyline v-for="path in paths" :key="path.color" :points="path.cells.map(cell => `${cell.x + .5},${cell.y + .5}`).join(' ')" :stroke="colors.get(path.color)" fill="none" stroke-width="0.2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  watch,
} from "vue";
import { PALETTE, type Arena, type Cell, type Piece } from "@color-link/shared";
import { cellAtPoint, orthogonalCellsBetween } from "./pointer-geometry";
import {
  TOKEN_DRAG_START_EVENT,
  type TokenDragStartDetail,
} from "../../services/token-drag";
import ForfeitControl from "../room/ForfeitControl.vue";
import { useRoom } from "../../composables/useRoom";

const props = withDefaults(
  defineProps<{
    arena: Arena;
    thumbnail?: boolean;
    pieces?: Piece[];
    selected?: Cell[];
    paths?: { color: string; cells: Cell[] }[];
    interactive?: boolean;
    showInactive?: boolean;
    gestures?: boolean;
    allowInactiveGestures?: boolean;
    tokenDrops?: boolean;
    maxCellSize?: number;
  }>(),
  {
    pieces: () => [],
    selected: () => [],
    paths: () => [],
    interactive: false,
    showInactive: false,
    gestures: false,
    allowInactiveGestures: false,
    tokenDrops: false,
    maxCellSize: 56,
  },
);
const emit = defineEmits<{
  cell: [cell: Cell];
  "stroke-start": [cell: Cell];
  "stroke-move": [cell: Cell];
  "stroke-end": [cell: Cell | null];
  "stroke-cancel": [];
  "token-drop": [drop: { color: string; cell: Cell | null }];
}>();

const { room, session } = useRoom();
const pathMask = `path-mask-${useId()}`;
const inMobileOptions = computed(
  () => !!room.value && !session.value?.viewer && room.value.phase !== "lobby",
);
const stage = ref<HTMLElement>();
const grid = ref<HTMLElement>();
const scrollBox = ref<HTMLElement>();
const cellSize = ref(32);
const corner = ref(false);
try {
  corner.value = props.thumbnail || localStorage.getItem("color-link.corner-view") === "true";
} catch {
  /* Viewing still works without storage. */
}
const bounds = computed(() => {
  const cells = props.arena.cells;
  if (props.showInactive || !cells.length)
    return { x: 0, y: 0, width: props.arena.width, height: props.arena.height };
  const x = Math.min(...cells.map((cell) => cell.x));
  const y = Math.min(...cells.map((cell) => cell.y));
  return {
    x,
    y,
    width: Math.max(...cells.map((cell) => cell.x)) - x + 1,
    height: Math.max(...cells.map((cell) => cell.y)) - y + 1,
  };
});
watch(corner, (value) => {
  try {
    localStorage.setItem("color-link.corner-view", String(value));
  } catch {
    /* The setting remains available for this session. */
  }
  cancelGesture();
  clearTokenDrag();
  scheduleFit();
});
const tokenPreview = ref<{ color: string; cell: Cell | null } | null>(null);
let resizeObserver: ResizeObserver | undefined;
let fitFrame = 0;
let tokenPointerId: number | null = null;
let tokenDragColor = "";
let tokenDragOrigin = { x: 0, y: 0 };
let tokenDragMoved = false;
function fitBoard() {
  const box = scrollBox.value;
  if (!box) return;
  const style = getComputedStyle(box);
  const width =
    box.clientWidth -
    parseFloat(style.paddingLeft) -
    parseFloat(style.paddingRight) -
    8;
  const height =
    box.clientHeight -
    parseFloat(style.paddingTop) -
    parseFloat(style.paddingBottom) -
    8;
  if (width <= 0 || height <= 0) return;
  const b = bounds.value;
  const projectedWidth = corner.value
    ? (b.width + b.height) * Math.SQRT1_2
    : b.width;
  const projectedHeight = corner.value
    ? (b.width + b.height) * Math.SQRT1_2 * Math.cos((50 * Math.PI) / 180)
    : b.height;
  const fittedSize = Math.min(
    props.maxCellSize,
    (width - 16) / projectedWidth,
    (height - 24) / projectedHeight,
  );
  const nextSize = Math.max(Math.max(b.width, b.height) > 24 ? 20 : 0, fittedSize);
  if (Math.abs(cellSize.value - nextSize) > 0.25) {
    if (Math.abs(cellSize.value - nextSize) > 0.5) {
      cancelGesture();
      clearTokenDrag();
    }
    cellSize.value = nextSize;
  }
}
function scheduleFit() {
  if (fitFrame) cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(() => {
    fitFrame = 0;
    fitBoard();
  });
}
let activePointer: number | null = null;
let previousCell: Cell | null = null;
const key = (cell: Cell) => `${cell.x},${cell.y}`;
const active = computed(() => new Set(props.arena.cells.map(key)));
const piecesByCell = computed(
  () => new Map(props.pieces.map((piece) => [key(piece), piece])),
);
const selectedCells = computed(() => new Set(props.selected.map(key)));
const colors = new Map(PALETTE.map((color) => [color.id, color.color]));
const cells = computed(() =>
  Array.from(
    { length: bounds.value.width * bounds.value.height },
    (_, index) => ({
      x: bounds.value.x + (index % bounds.value.width),
      y: bounds.value.y + Math.floor(index / bounds.value.width),
    }),
  ),
);

function targetCell(target: EventTarget | null): Cell | null {
  const button =
    target instanceof Element
      ? target.closest<HTMLElement>("[data-cell-x][data-cell-y]")
      : null;
  if (!button) return null;
  return { x: Number(button.dataset.cellX), y: Number(button.dataset.cellY) };
}
function mappedPoint(clientX: number, clientY: number): Cell | null {
  const rect = grid.value?.getBoundingClientRect();
  if (!rect) return null;
  const b = bounds.value;
  if (!corner.value) {
    const cell = cellAtPoint(clientX, clientY, rect, b.width, b.height);
    return cell ? { x: cell.x + b.x, y: cell.y + b.y } : null;
  }
  const dx = clientX - (rect.left + rect.width / 2);
  const dy =
    (clientY - (rect.top + rect.height / 2)) / Math.cos((50 * Math.PI) / 180);
  const x = Math.floor(
    ((dx - dy) * Math.SQRT1_2 + (b.width * cellSize.value) / 2) /
      cellSize.value,
  );
  const y = Math.floor(
    ((dx + dy) * Math.SQRT1_2 + (b.height * cellSize.value) / 2) /
      cellSize.value,
  );
  return x >= 0 && y >= 0 && x < b.width && y < b.height
    ? { x: x + b.x, y: y + b.y }
    : null;
}
function pointCell(event: PointerEvent): Cell | null {
  return mappedPoint(event.clientX, event.clientY) ?? targetCell(event.target);
}
function canVisit(cell: Cell) {
  return (
    cell.x >= 0 &&
    cell.y >= 0 &&
    cell.x < props.arena.width &&
    cell.y < props.arena.height &&
    (props.allowInactiveGestures || active.value.has(key(cell)))
  );
}
function pointerDown(event: PointerEvent) {
  if (
    !props.interactive ||
    !props.gestures ||
    event.button !== 0 ||
    event.isPrimary === false ||
    activePointer !== null
  )
    return;
  const cell = pointCell(event);
  if (!cell || !canVisit(cell)) return;
  event.preventDefault();
  activePointer = event.pointerId;
  previousCell = cell;
  try {
    stage.value?.setPointerCapture(event.pointerId);
  } catch {
    /* Synthetic and older browser events may not support capture. */
  }
  emit("stroke-start", cell);
}
function moveTo(event: PointerEvent) {
  const next = pointCell(event);
  if (!next || !previousCell) return;
  const segment = orthogonalCellsBetween(previousCell, next);
  for (const cell of segment) {
    if (!canVisit(cell)) break;
    emit("stroke-move", cell);
    previousCell = cell;
  }
}
function pointerMove(event: PointerEvent) {
  if (activePointer !== event.pointerId) return;
  const samples =
    typeof event.getCoalescedEvents === "function"
      ? event.getCoalescedEvents()
      : [];
  for (const sample of samples.length ? samples : [event]) moveTo(sample);
}
function finish(event: PointerEvent, cancelled = false) {
  if (activePointer !== event.pointerId) return;
  const releaseCell = cancelled ? null : pointCell(event);
  if (!cancelled) moveTo(event);
  activePointer = null;
  previousCell = null;
  try {
    if (stage.value?.hasPointerCapture(event.pointerId))
      stage.value.releasePointerCapture(event.pointerId);
  } catch {
    /* Capture may already be released. */
  }
  if (cancelled) emit("stroke-cancel");
  else emit("stroke-end", releaseCell);
}
function pointerUp(event: PointerEvent) {
  finish(event);
}
function pointerCancel(event: PointerEvent) {
  finish(event, true);
}
function lostCapture(event: PointerEvent) {
  if (activePointer !== event.pointerId) return;
  activePointer = null;
  previousCell = null;
  emit("stroke-cancel");
}
function cancelGesture() {
  if (activePointer === null) return;
  const pointerId = activePointer;
  activePointer = null;
  previousCell = null;
  try {
    if (stage.value?.hasPointerCapture(pointerId))
      stage.value.releasePointerCapture(pointerId);
  } catch {
    /* Capture may already be released. */
  }
  emit("stroke-cancel");
}
function cellClick(event: MouseEvent, cell: Cell) {
  if (!props.interactive || (props.gestures && event.detail !== 0)) return;
  emit("cell", cell);
}
function tokenPoint(event: PointerEvent): Cell | null {
  return mappedPoint(event.clientX, event.clientY);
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
  if (
    Math.hypot(
      event.clientX - tokenDragOrigin.x,
      event.clientY - tokenDragOrigin.y,
    ) < 5
  )
    return;
  tokenDragMoved = true;
  tokenPreview.value = { color: tokenDragColor, cell: tokenPoint(event) };
}
function endTokenDrag(event: PointerEvent) {
  if (tokenPointerId !== event.pointerId) return;
  if (
    Math.hypot(
      event.clientX - tokenDragOrigin.x,
      event.clientY - tokenDragOrigin.y,
    ) >= 5
  )
    tokenDragMoved = true;
  if (!tokenDragMoved) {
    clearTokenDrag();
    return;
  }
  const cell = tokenPoint(event);
  const color = tokenDragColor;
  clearTokenDrag();
  emit("token-drop", {
    color,
    cell: cell && active.value.has(key(cell)) ? cell : null,
  });
}
function cancelTokenDrag(event: PointerEvent) {
  if (tokenPointerId !== event.pointerId) return;
  clearTokenDrag();
}
function clearTokenDrag() {
  tokenPointerId = null;
  tokenDragColor = "";
  tokenDragMoved = false;
  tokenPreview.value = null;
}
onBeforeUnmount(() => {
  cancelGesture();
  resizeObserver?.disconnect();
  window.removeEventListener("resize", scheduleFit);
  if (fitFrame) cancelAnimationFrame(fitFrame);
  window.removeEventListener(TOKEN_DRAG_START_EVENT, beginTokenDrag);
  window.removeEventListener("pointermove", moveTokenDrag);
  window.removeEventListener("pointerup", endTokenDrag);
  window.removeEventListener("pointercancel", cancelTokenDrag);
});
onMounted(async () => {
  await nextTick();
  fitBoard();
  if (typeof ResizeObserver !== "undefined" && scrollBox.value) {
    resizeObserver = new ResizeObserver(scheduleFit);
    resizeObserver.observe(scrollBox.value);
  }
  window.addEventListener("resize", scheduleFit);
  if (props.thumbnail) return;
  window.addEventListener(TOKEN_DRAG_START_EVENT, beginTokenDrag);
  window.addEventListener("pointermove", moveTokenDrag);
  window.addEventListener("pointerup", endTokenDrag);
  window.addEventListener("pointercancel", cancelTokenDrag);
});
watch(
  [
    () => bounds.value.x,
    () => bounds.value.y,
    () => bounds.value.width,
    () => bounds.value.height,
  ],
  async () => {
    cancelGesture();
    clearTokenDrag();
    await nextTick();
    fitBoard();
  },
);
watch(
  () => [props.interactive, props.tokenDrops],
  ([interactive, tokenDrops]) => {
    if (!interactive) cancelGesture();
    if (!interactive || !tokenDrops) clearTokenDrag();
  },
);
</script>

<template>
  <div class="board-container">
    <div v-if="!thumbnail" class="board-toolbar" :class="{ 'toolbar-moved': inMobileOptions }">
      <span class="muted">{{ arena.cells.length }} tiles</span><ForfeitControl v-if="room && !session?.viewer && room.phase !== 'finished' && room.phase !== 'lobby'" />
      ><Teleport to="#topbar-view" :disabled="!inMobileOptions"
        ><button
          class="button quiet view-toggle"
          data-testid="corner-view"
          :aria-pressed="corner"
          @click="corner = !corner"
        >
          {{ corner ? "Corner view" : "Overhead" }}
        </button></Teleport
      >
    </div>
    <div
      ref="scrollBox"
      class="board-scroll"
      :class="{ 'corner-view': corner, 'large-board': Math.max(bounds.width, bounds.height) > 24 }"
    >
      <div
        ref="stage"
        class="board-stage"
        :class="{ 'gesture-board': interactive && gestures }"
        :style="{
          '--columns': bounds.width,
          '--rows': bounds.height,
          '--cell-size': `${cellSize}px`,
        }"
        data-testid="board-stage"
        @pointerdown="pointerDown"
        @pointermove="pointerMove"
        @pointerup="pointerUp"
        @pointercancel="pointerCancel"
        @lostpointercapture="lostCapture"
      >
        <div
          ref="grid"
          class="checkerboard"
          role="group"
          aria-label="Arena board"
          data-testid="game-board-grid"
        >
          <component
            :is="thumbnail ? 'span' : 'button'"
            v-for="cell in cells"
            :key="key(cell)"
            type="button"
            class="board-cell"
            :class="{
              dark: (cell.x + cell.y) % 2 === 1,
              inactive: !active.has(key(cell)),
              selected: selectedCells.has(key(cell)),
              'show-inactive': showInactive,
              'exposed-bottom': !active.has(key({ x: cell.x, y: cell.y + 1 })),
              'exposed-left': !active.has(key({ x: cell.x - 1, y: cell.y })),
            }"
            :disabled="
              !interactive ||
              (!showInactive && !active.has(key(cell)) && !gestures)
            "
            :aria-label="`Cell ${cell.x + 1}, ${cell.y + 1}${piecesByCell.get(key(cell)) ? `, color ${piecesByCell.get(key(cell))!.color}` : ''}${!active.has(key(cell)) ? ', outside arena' : ''}`"
            :data-testid="`board-cell-${cell.x}-${cell.y}`"
            :data-cell-x="cell.x"
            :data-cell-y="cell.y"
            @click="cellClick($event, cell)"
          >
            <span v-if="piecesByCell.get(key(cell))?.color.length && piecesByCell.get(key(cell))!.color.length > 1" class="board-piece-label">{{ piecesByCell.get(key(cell))!.color }}</span>
            <Transition name="node"
              ><span
                v-if="piecesByCell.has(key(cell))"
                :key="piecesByCell.get(key(cell))!.color"
                class="board-piece"
                :data-color="piecesByCell.get(key(cell))!.color"
                :style="{
                  '--piece-color': colors.get(
                    piecesByCell.get(key(cell))!.color,
                  ),
                }"
                aria-hidden="true"
                ><template v-if="corner"
                  ><span
                    v-for="layer in 8"
                    :key="layer"
                    class="piece-layer"
                    :style="{ '--layer': layer }"
                  ></span
                  ><span class="piece-face piece-top"></span></template></span
            ></Transition>
            <span
              v-if="tokenPreview?.cell && key(tokenPreview.cell) === key(cell)"
              class="token-drop-preview"
              :class="{ invalid: !active.has(key(cell)) }"
              :style="{ '--piece-color': colors.get(tokenPreview.color) }"
              aria-hidden="true"
            ></span>
            <span
              v-else-if="showInactive && !active.has(key(cell))"
              class="inactive-marker"
              aria-hidden="true"
              >·</span
            >
          </component>
        </div>
        <svg
          class="path-overlay"
          :viewBox="`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`"
          preserveAspectRatio="none"
          aria-label="Connection paths"
        >
          <defs>
            <mask
              :id="pathMask"
              maskUnits="userSpaceOnUse"
              :x="bounds.x"
              :y="bounds.y"
              :width="bounds.width"
              :height="bounds.height"
            >
              <rect
                :x="bounds.x"
                :y="bounds.y"
                :width="bounds.width"
                :height="bounds.height"
                fill="white"
              />
              <circle
                v-for="piece in pieces"
                :key="key(piece)"
                :cx="piece.x + 0.5"
                :cy="piece.y + 0.5"
                r=".36"
                fill="black"
              />
            </mask>
          </defs>
          <g :mask="`url(#${pathMask})`">
            <polyline
              class="path-shadow"
              v-for="path in paths"
              :key="`shadow-${path.color}`"
              :points="
                path.cells
                  .map((cell) => `${cell.x + (corner ? 0.41 : 0.5)},${cell.y + 0.59}`)
                  .join(' ')
              "
              :stroke="`color-mix(in srgb, ${colors.get(path.color)}, black 55%)`"
              fill="none"
              stroke-width="0.27"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <polyline
              class="path-rail"
              v-for="path in paths"
              :key="path.color"
              :points="
                path.cells
                  .map((cell) => `${cell.x + 0.5},${cell.y + 0.5}`)
                  .join(' ')
              "
              :stroke="colors.get(path.color)"
              fill="none"
              stroke-width="0.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <g
              v-for="path in paths"
              :key="`highlights-${path.color}`"
              :style="{ color: colors.get(path.color) }"
            >
              <line
                v-for="(cell, index) in path.cells.slice(1)"
                :key="`${cell.x},${cell.y}`"
                class="path-highlight"
                :x1="path.cells[index]!.x + 0.5"
                :y1="path.cells[index]!.y + 0.5"
                :x2="cell.x + 0.5"
                :y2="cell.y + 0.5"
                pathLength="1"
                stroke-width="0.06"
                stroke-linecap="round"
              />
            </g>
          </g>
        </svg>
      </div>
    </div>
  </div>
</template>

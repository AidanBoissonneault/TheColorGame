<script setup lang="ts">
import type { BoardProps, BoardEvents } from "./board-types";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  watch,
} from "vue";
import { PALETTE } from "./palette";
import { MIN_PATH_CELLS, type Arena, type Cell, type Piece } from "../board";
import { cellAtPoint, orthogonalCellsBetween } from "./pointer-geometry";
import {
  TOKEN_DRAG_START_EVENT,
  type TokenDragStartDetail,
} from "./token-drag";

const props = withDefaults(
  defineProps<BoardProps & { toolbarTarget?: string }>(),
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
const emit = defineEmits<BoardEvents>();


const pathMask = `path-mask-${useId()}`;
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

const triangle = computed(() => props.arena.tile === "triangle");
const hex = computed(() => props.arena.tile === "hexagon");
const extent = computed(() => {
  const {width,height} = bounds.value;
  if (triangle.value) return {width:(width+1)/2, height:height*Math.sqrt(3)/2};
  if (hex.value) return {width:width+.5, height:(height*.75+.25)*2/Math.sqrt(3)};
  return {width,height};
});
function center(c: Cell) {
  const b = bounds.value;
  if (triangle.value) return {
    x:b.x+(c.x-b.x+1)/2,
    y:b.y+(c.y-b.y+((c.x+c.y)%2 ? 1/3 : 2/3))*Math.sqrt(3)/2
  };
  if (hex.value) return {
    x:c.x+.5+(c.y%2)*.5,
    y:b.y+((c.y-b.y)*1.5+1)/Math.sqrt(3)
  };
  return {x:c.x+.5,y:c.y+.5};
}
function tileStyle(c: Cell) {
  if (!triangle.value && !hex.value) return;
  const p = center(c);
  const down = (c.x+c.y)%2;
  const height = triangle.value ? Math.sqrt(3)/2 : 2/Math.sqrt(3);
  const top = triangle.value ? (down ? 1/3 : 2/3) : .5;
  const unit = cellSize.value;
  return {
    left:(p.x-bounds.value.x-.5)*unit+'px',
    top:(p.y-bounds.value.y-top*height)*unit+'px',
    width:unit+'px',height:height*unit+'px',
    '--center':top*100+'%',
    clipPath:hex.value ? 'polygon(50% 1%,99% 25%,99% 75%,50% 99%,1% 75%,1% 25%)'
      : down ? 'polygon(1% 1%,99% 1%,50% 99%)' : 'polygon(50% 1%,99% 99%,1% 99%)'
  };
}
const recent = computed(() => new Set(props.recent?.map(key)));
const connected = computed(() => props.paths.filter(path =>
  path.cells.length >= MIN_PATH_CELLS &&
  [path.cells[0]!,path.cells.at(-1)!].every(c => piecesByCell.value.get(key(c))?.color === path.color)
));
// Every shared edge has the same center spacing within a tessellation.
function wireLength(count:number) {
  return Math.max(0,count-1) * (triangle.value ? 1 / Math.sqrt(3) : 1);
}
function points(cells: Cell[], shadow=false) {
  return cells.map(c => {
    const p = center(c);
    return [p.x-(shadow && corner.value ? .09 : 0),p.y+(shadow ? .09 : 0)].join(',');
  }).join(' ');
}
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
let tokenThreshold = 5;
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
  const b = extent.value;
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
  if (triangle.value || hex.value) {
    const hit = document.elementFromPoint(clientX,clientY);
    return grid.value?.contains(hit) ? targetCell(hit) : null;
  }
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
let press: { id:number; time:number; cell:Cell } | null = null;
let previousPoint = {x:0,y:0};
function pointerDown(event: PointerEvent) {
  previousPoint = {x:event.clientX,y:event.clientY};
  if (props.interactive && props.tokenDrops && !props.gestures && event.button === 0) {
    const cell = targetCell(event.target);
    press = cell ? {id:event.pointerId,time:event.timeStamp,cell} : null;
  }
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
  if (triangle.value || hex.value) {
    const dx = event.clientX-previousPoint.x, dy = event.clientY-previousPoint.y;
    const steps = Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(1,cellSize.value*.1)));
    for (let i=1;i<=steps;i++) {
      const c = mappedPoint(previousPoint.x+dx*i/steps,previousPoint.y+dy*i/steps);
      if (c && canVisit(c) && previousCell && key(c)!==key(previousCell)) {
        emit("stroke-move",c);
        previousCell=c;
      }
    }
    previousPoint={x:event.clientX,y:event.clientY};
    return;
  }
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
  press = null;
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
  const start = press;
  press = null;
  if (props.tokenDrops && !props.gestures && event.detail) {
    if (!start || key(start.cell)!==key(cell)) return;
    if (event.timeStamp-start.time >= 420) return emit("hold",cell);
  }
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
  tokenThreshold = detail.pointerType === "touch" ? 14 : 5;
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
    ) < tokenThreshold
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
    ) >= tokenThreshold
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
    () => props.arena.tile,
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
    <div v-if="!thumbnail" class="board-toolbar" :class="{ 'toolbar-moved': !!toolbarTarget }">
      <span class="muted">{{ arena.cells.length }} tiles</span>
      <slot name="toolbar" />
      <Teleport :to="toolbarTarget || 'body'" :disabled="!toolbarTarget"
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
        :class="{ polygonal: triangle || hex, triangular: triangle, 'gesture-board': interactive && gestures }"
        :style="{
          '--columns': extent.width,
          '--rows': extent.height,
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
            :style="[tileStyle(cell), recent.has(key(cell)) && piecesByCell.has(key(cell))
              ? { backgroundColor: playerColor } : undefined]"
            @contextmenu="tokenDrops && $event.preventDefault()"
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
            <Transition name="node"
              ><span
                v-if="piecesByCell.has(key(cell))"
                :key="piecesByCell.get(key(cell))!.color"
                class="board-piece" :class="{recent: recent.has(key(cell))}"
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
          :viewBox="`${bounds.x} ${bounds.y} ${extent.width} ${extent.height}`"
          preserveAspectRatio="none"
          aria-label="Connection paths"
        >
          <defs>
            <mask
              :id="pathMask"
              maskUnits="userSpaceOnUse"
              :x="bounds.x"
              :y="bounds.y"
              :width="extent.width"
              :height="extent.height"
            >
              <rect
                :x="bounds.x"
                :y="bounds.y"
                :width="extent.width"
                :height="extent.height"
                fill="white"
              />
              <circle
                v-for="piece in pieces"
                :key="key(piece)"
                :cx="center(piece).x"
                :cy="center(piece).y"
                :r="triangle ? .215 : .36"
                fill="black"
              />
            </mask>
          </defs>
          <g :mask="`url(#${pathMask})`">
            <polyline
              class="path-shadow"
              v-for="path in paths"
              :key="`shadow-${path.color}`"
              :points="points(path.cells,true)"
              :stroke-dasharray="wireLength(path.cells.length) + ' 8192'"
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
              :points="points(path.cells)"
              :stroke-dasharray="wireLength(path.cells.length) + ' 8192'"
              :stroke="colors.get(path.color)"
              fill="none"
              stroke-width="0.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <polyline v-for="path in paths" :key="'light-'+path.color" class="wire-light"
              :points="points(path.cells)" fill="none" stroke="white" opacity=".38"
              :stroke-dasharray="wireLength(path.cells.length) + ' 8192'"
              stroke-width=".06" stroke-linecap="round" stroke-linejoin="round"/>
            <polyline v-for="path in connected" :key="'spark-'+path.color" class="wire-spark"
              :points="points(path.cells)"
              :stroke-dasharray="wireLength(path.cells.length) + ' 8192'" fill="none" stroke="white" stroke-width=".085" stroke-linecap="round"/>
          </g>
        </svg>
      </div>
    </div>
  </div>
</template>

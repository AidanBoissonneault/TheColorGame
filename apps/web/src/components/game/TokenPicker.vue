<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { PALETTE } from "@byaidan/sdk/visuals";
import ColorPalette from "../ui/ColorPalette.vue";
import {
  TOKEN_DRAG_START_EVENT,
  type TokenDragStartDetail,
} from "@byaidan/sdk/visuals/token-drag";
import { useCompactLayout } from "../../composables/useCompactLayout";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    counts?: Record<string, number>;
    disabled?: boolean;
    ids?: string[];
    newColor?: string;
    dragToBoard?: boolean;
    topbar?: boolean;
  }>(),
  { dragToBoard: false },
);
const emit = defineEmits<{ pick: [color: string]; "update:modelValue": [color: string] }>();
const compact = useCompactLayout();
const open = ref(false);
const toggle = ref<HTMLButtonElement>();
const dialog = ref<HTMLElement>();
const previousBodyOverflow = ref("");
const dragPointerId = ref<number | null>(null);
const isDragging = ref(false);
let dragStart = { x: 0, y: 0 };
let dragMoved = false;
let dragThreshold = 5;
let lastCompletedDrag = false;
const colors = computed(() =>
  props.ids
    ? PALETTE.filter((color) => props.ids!.includes(color.id))
    : PALETTE,
);
watch(
  colors,
  (available) => {
    if (
      available.length &&
      !available.some((item) => item.id === props.modelValue)
    )
      emit("update:modelValue", available[0]!.id);
  },
  { immediate: true },
);
const selected = computed(
  () =>
    colors.value.find((color) => color.id === props.modelValue) ??
    PALETTE.find((color) => color.id === props.modelValue),
);
const mobile = () => compact.value;

function close() {
  if (!open.value) return;
  open.value = false;
  document.removeEventListener("keydown", onKeyDown);
  document.body.style.overflow = previousBodyOverflow.value;
  void nextTick(() => toggle.value?.focus());
}
function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.preventDefault();
    close();
    return;
  }
  if (event.key !== "Tab" || !dialog.value) return;
  const focusable = [
    ...dialog.value.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
    ),
  ];
  if (!focusable.length) {
    event.preventDefault();
    dialog.value.focus();
    return;
  }
  const first = focusable[0]!;
  const last = focusable.at(-1)!;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
function show() {
  if (props.disabled || !mobile()) return;
  open.value = true;
  previousBodyOverflow.value = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  document.addEventListener("keydown", onKeyDown);
  void nextTick(() =>
    dialog.value?.querySelector<HTMLElement>("button:not(:disabled)")?.focus(),
  );
}
function backdropClick(event: MouseEvent) {
  if (event.target === event.currentTarget) close();
}
function onTokenDragStart(event: Event) {
  const detail = (event as CustomEvent<TokenDragStartDetail>).detail;
  dragPointerId.value = detail.pointerId;
  dragThreshold = detail.pointerType === "touch" ? 14 : 5;
  dragStart = { x: detail.clientX, y: detail.clientY };
  dragMoved = false;
  isDragging.value = false;
}
function onPointerMove(event: PointerEvent) {
  if (dragPointerId.value !== event.pointerId) return;
  if (
    Math.hypot(event.clientX - dragStart.x, event.clientY - dragStart.y) >= dragThreshold
  ) {
    dragMoved = true;
    isDragging.value = true;
  }
}
function onPointerEnd(event: PointerEvent) {
  if (dragPointerId.value !== event.pointerId) return;
  if (Math.hypot(event.clientX - dragStart.x, event.clientY - dragStart.y) >= dragThreshold)
    dragMoved = true;
  lastCompletedDrag = dragMoved;
  isDragging.value = false;
  dragPointerId.value = null;
  if (!dragMoved) close();
  window.setTimeout(() => {
    lastCompletedDrag = false;
  }, 120);
}
function onPointerCancel(event: PointerEvent) {
  if (dragPointerId.value !== event.pointerId) return;
  dragPointerId.value = null;
  dragMoved = false;
  isDragging.value = false;
}
function selectColor(nextColor: string) {
  emit("pick", nextColor);
  emit("update:modelValue", nextColor);
  if (
    open.value &&
    mobile() &&
    dragPointerId.value === null &&
    !lastCompletedDrag
  )
    close();
}
onMounted(() => {
  window.addEventListener(TOKEN_DRAG_START_EVENT, onTokenDragStart);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerEnd);
  window.addEventListener("pointercancel", onPointerCancel);
});
onBeforeUnmount(() => {
  document.removeEventListener("keydown", onKeyDown);
  window.removeEventListener(TOKEN_DRAG_START_EVENT, onTokenDragStart);
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerEnd);
  window.removeEventListener("pointercancel", onPointerCancel);
  if (open.value) document.body.style.overflow = previousBodyOverflow.value;
});
</script>

<template>
  <Teleport to="#topbar-token" :disabled="!compact || !topbar"
    ><div class="token-picker">
      <button
        ref="toggle"
        type="button"
        class="button secondary token-picker-toggle"
        data-testid="open-token-picker"
        :disabled="disabled"
        :aria-expanded="open"
        aria-haspopup="dialog"
        aria-label="Choose available token"
        @click="show"
      >
        <span
          class="palette-chip"
          :style="{ '--piece-color': selected?.color }"
          aria-hidden="true"
        ></span>
        <span v-if="newColor === modelValue" aria-hidden="true">+</span>
        <span class="token-toggle-label">Choose token</span>
      </button>
      <div
        class="token-picker-content"
        :class="{ open, dragging: isDragging }"
        data-testid="token-picker-backdrop"
        @click="backdropClick"
      >
        <section
          ref="dialog"
          class="token-picker-dialog"
          data-testid="token-picker-dialog"
          :role="open ? 'dialog' : undefined"
          :aria-modal="open ? 'true' : undefined"
          :aria-label="open ? 'Choose a color token' : undefined"
          tabindex="-1"
        >
          <header class="token-picker-dialog-heading">
            <h2>Choose a token</h2>
            <button
              type="button"
              class="button quiet token-picker-close"
              data-testid="close-token-picker"
              aria-label="Close token picker"
              @click="close"
            >
              Close
            </button>
          </header>
          <ColorPalette
            :model-value="modelValue"
            :counts="counts"
            :disabled="disabled"
            :ids="ids"
            :new-color="newColor"
            :drag-to-board="dragToBoard"
            @update:model-value="selectColor"
          />
        </section>
      </div></div
  ></Teleport>
</template>

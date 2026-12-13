<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { PALETTE } from "@color-link/shared";
import { TOKEN_DRAG_START_EVENT } from "../../services/token-drag";
const props = withDefaults(
  defineProps<{
    modelValue: string;
    counts?: Record<string, number>;
    disabled?: boolean;
    ids?: string[];
    newColor?: string;
    dragToBoard?: boolean;
  }>(),
  { dragToBoard: false },
);
const page = ref(0);
const pageSize = 48;
const colors = computed(() => {
  const allowed = props.ids ? new Set(props.ids) : null;
  return PALETTE.filter((color, index) =>
    (allowed ? allowed.has(color.id) : index < 16) && (props.counts?.[color.id] ?? 0) < 2,
  );
});
const pageCount = computed(() => Math.max(1, Math.ceil(colors.value.length / pageSize)));
watch(pageCount, count => { page.value = Math.min(page.value, count - 1); });
const visibleColors = computed(() => colors.value.slice(page.value * pageSize, (page.value + 1) * pageSize));
const emit = defineEmits<{ "update:modelValue": [color: string] }>();
function beginDrag(color: string, event: PointerEvent) {
  if (
    props.disabled ||
    !props.dragToBoard ||
    event.button !== 0 ||
    event.isPrimary === false
  )
    return;
  window.dispatchEvent(
    new CustomEvent(TOKEN_DRAG_START_EVENT, {
      detail: {
        color,
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        pointerType: event.pointerType,
      },
    }),
  );
  emit("update:modelValue", color);
  if (event.pointerType === "touch") event.preventDefault();
}
</script>
<template>
  <div>
  <div class="color-palette" role="group" aria-label="Piece color">
    <button
      v-for="color in visibleColors"
      :key="color.id"
      type="button"
      class="palette-piece"
      :class="{
        selected: modelValue === color.id,
        'token-draggable': dragToBoard,
      }"
      :style="{ '--piece-color': color.color }"
      :aria-label="`Color ${color.label}${color.id === newColor ? ', new color' : ''}`"
      :aria-pressed="modelValue === color.id"
      :data-color="color.id"
      :data-testid="`color-${color.id}`"
      :disabled="disabled || (counts?.[color.id] ?? 0) >= 2"
      @pointerdown="beginDrag(color.id, $event)"
      @click="emit('update:modelValue', color.id)"
    >
      <span class="palette-chip" aria-hidden="true"></span>
      <span v-if="color.id === newColor" class="new-color" aria-hidden="true">+</span>
      <small v-if="color.id.length > 1 && !counts">{{ color.label }}</small>
      <small v-if="counts">{{ 2 - (counts[color.id] ?? 0) }}</small>
    </button>
  </div>
  <div v-if="pageCount > 1" class="palette-pages">
    <button type="button" class="button quiet" :disabled="page === 0" @click="page--">Previous</button>
    <span>Page {{ page + 1 }} of {{ pageCount }}</span>
    <button type="button" class="button quiet" :disabled="page >= pageCount - 1" @click="page++">Next</button>
  </div>
  </div>
</template>

<style scoped>
.new-color {
  position: absolute;
  left: calc(50% + 12px);
  top: 0;
  color: var(--yellow);
  pointer-events: none;
}
.palette-piece.token-draggable {
  touch-action: none;
  user-select: none;
  -webkit-user-drag: none;
}
</style>

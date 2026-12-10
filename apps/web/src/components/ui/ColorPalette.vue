<script setup lang="ts">
import { computed } from "vue";
import { PALETTE } from "@color-link/shared";
import { TOKEN_DRAG_START_EVENT } from "../../services/token-drag";
const props = withDefaults(
  defineProps<{
    modelValue: string;
    counts?: Record<string, number>;
    disabled?: boolean;
    ids?: string[];
    dragToBoard?: boolean;
  }>(),
  { dragToBoard: false },
);
const colors = computed(() =>
  PALETTE.filter(
    (color) =>
      (!props.ids || props.ids.includes(color.id)) &&
      (props.counts?.[color.id] ?? 0) < 2,
  ),
);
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
  <div class="color-palette" role="group" aria-label="Piece color">
    <button
      v-for="color in colors"
      :key="color.id"
      type="button"
      class="palette-piece"
      :class="{
        selected: modelValue === color.id,
        'token-draggable': dragToBoard,
      }"
      :style="{ '--piece-color': color.color }"
      :aria-label="`Color ${color.label}`"
      :aria-pressed="modelValue === color.id"
      :data-color="color.id"
      :data-testid="`color-${color.id}`"
      :disabled="disabled || (counts?.[color.id] ?? 0) >= 2"
      @pointerdown="beginDrag(color.id, $event)"
      @click="emit('update:modelValue', color.id)"
    >
      <span class="palette-chip" aria-hidden="true"></span>
      <small v-if="counts">{{ 2 - (counts[color.id] ?? 0) }}</small>
    </button>
  </div>
</template>

<style scoped>
.palette-piece.token-draggable {
  touch-action: none;
  user-select: none;
  -webkit-user-drag: none;
}
</style>

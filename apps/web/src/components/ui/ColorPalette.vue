<script setup lang="ts">
import { computed } from 'vue';
import { PALETTE } from '@color-link/shared';
const props = defineProps<{ modelValue: string; counts?: Record<string, number>; disabled?: boolean; ids?: string[] }>();
const colors = computed(() => props.ids ? PALETTE.filter(color => props.ids!.includes(color.id)) : PALETTE);
defineEmits<{ 'update:modelValue': [color: string] }>();
</script>
<template>
  <div class="color-palette" role="group" aria-label="Piece color">
    <button v-for="color in colors" :key="color.id" type="button" class="palette-piece" :class="{ selected: modelValue === color.id }" :style="{ '--piece-color': color.color }" :aria-label="`Color ${color.label}`" :aria-pressed="modelValue === color.id" :data-color="color.id" :data-testid="`color-${color.id}`" :disabled="disabled || (counts?.[color.id] ?? 0) >= 2" @click="$emit('update:modelValue', color.id)">
      <span class="palette-chip" aria-hidden="true"></span>
      <small v-if="counts">{{ 2 - (counts[color.id] ?? 0) }}</small>
    </button>
  </div>
</template>

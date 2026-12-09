<script setup lang="ts">
import { PALETTE } from '@color-link/shared';
defineProps<{ modelValue: string; counts?: Record<string, number>; disabled?: boolean }>();
defineEmits<{ 'update:modelValue': [color: string] }>();
</script>
<template>
  <div class="color-palette" role="group" aria-label="Piece color">
    <button v-for="color in PALETTE" :key="color.id" type="button" class="palette-piece" :class="{ selected: modelValue === color.id }" :style="{ '--piece-color': color.color }" :aria-label="`Color ${color.label}`" :aria-pressed="modelValue === color.id" :data-testid="`color-${color.id}`" :disabled="disabled || (counts?.[color.id] ?? 0) >= 2" @click="$emit('update:modelValue', color.id)">
      {{ color.label }}
      <small v-if="counts">{{ 2 - (counts[color.id] ?? 0) }}</small>
    </button>
  </div>
</template>

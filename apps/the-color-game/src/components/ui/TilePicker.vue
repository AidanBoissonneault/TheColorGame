<script setup lang="ts">
import type { Tile } from "@byaidan/sdk/board";
defineProps<{ selected: Tile; disabled?: boolean }>();
defineEmits<{ choose: [tile: Tile] }>();
const shapes = [
  ["square", "3,3 29,3 29,29 3,29", "#52ccff"],
  ["triangle", "16,2 31,29 1,29", "#ffd360"],
  ["hexagon", "16,0 30,8 30,24 16,32 2,24 2,8", "#62edba"],
] as const;
</script>
<template>
  <div class="tiles" role="group" aria-label="Tile shape">
    <button v-for="[tile, points, ink] in shapes" :key="tile" class="button secondary"
      :disabled="disabled" :aria-pressed="selected === tile" :style="{ '--tile': ink }" @click="$emit('choose', tile)">
      <svg viewBox="0 0 32 32" width="30" aria-hidden="true"><polygon :points="points" :fill="ink"/></svg>
      {{ tile }}
    </button>
  </div>
</template>
<style scoped>
.tiles { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; width:100% }
.tiles button { display:grid; justify-items:center; padding:14px 2px; font-size:clamp(.68rem, 3vw, .92rem); text-transform:capitalize }
.tiles button[aria-pressed=true] { outline:2px solid var(--tile); outline-offset:-2px; color:var(--tile); opacity:1 }
</style>

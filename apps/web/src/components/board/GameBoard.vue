<script setup lang="ts">
import { computed, ref } from 'vue';
import { PALETTE, type Arena, type Cell, type Piece } from '@color-link/shared';
const props = withDefaults(defineProps<{ arena: Arena; pieces?: Piece[]; selected?: Cell[]; paths?: { color: string; cells: Cell[] }[]; interactive?: boolean; showInactive?: boolean }>(), { pieces: () => [], selected: () => [], paths: () => [], interactive: false, showInactive: false });
defineEmits<{ cell: [cell: Cell] }>();
const coarsePointer = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
const zoom = ref(coarsePointer ? 44 : 32);
const key = (cell: Cell) => `${cell.x},${cell.y}`;
const active = computed(() => new Set(props.arena.cells.map(key)));
const piecesByCell = computed(() => new Map(props.pieces.map(piece => [key(piece), piece])));
const selectedCells = computed(() => new Set(props.selected.map(key)));
const colors = new Map(PALETTE.map(color => [color.id, color.color]));
const cells = computed(() => Array.from({ length: props.arena.width * props.arena.height }, (_, index) => ({ x: index % props.arena.width, y: Math.floor(index / props.arena.width) })));
</script>
<template>
  <div class="board-container">
    <div class="board-toolbar">
      <span class="muted">{{ arena.width }} × {{ arena.height }} <span aria-hidden="true">·</span> {{ arena.cells.length }} tiles</span>
      <label class="zoom-control">Zoom <input v-model.number="zoom" type="range" min="22" max="48" aria-label="Board zoom" /></label>
    </div>
    <div class="board-scroll" tabindex="0" aria-label="Scrollable game board">
      <div class="board-stage" :style="{ '--cell-size': `${zoom}px`, '--columns': arena.width, '--rows': arena.height }">
        <div class="checkerboard" role="group" aria-label="Arena board">
          <button v-for="cell in cells" :key="key(cell)" type="button" class="board-cell" :class="{ dark: (cell.x + cell.y) % 2 === 1, inactive: !active.has(key(cell)), selected: selectedCells.has(key(cell)), 'show-inactive': showInactive }" :disabled="!interactive || (!showInactive && !active.has(key(cell)))" :aria-label="`Cell ${cell.x + 1}, ${cell.y + 1}${piecesByCell.get(key(cell)) ? `, color ${piecesByCell.get(key(cell))!.color}` : ''}${!active.has(key(cell)) ? ', outside arena' : ''}`" :data-testid="`board-cell-${cell.x}-${cell.y}`" @click="$emit('cell', cell)">
            <span v-if="piecesByCell.has(key(cell))" class="board-piece" :data-color="piecesByCell.get(key(cell))!.color" :style="{ '--piece-color': colors.get(piecesByCell.get(key(cell))!.color) }" aria-hidden="true"></span>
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

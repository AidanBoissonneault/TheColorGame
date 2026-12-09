<script setup lang="ts">
import { ref } from 'vue';
import type { Cell } from '@color-link/shared';
import { useRoom } from '../../composables/useRoom';
import ArcadePanel from '../ui/ArcadePanel.vue';
import GameBoard from '../board/GameBoard.vue';
const { room, command, busy, isMyTurn } = useRoom();
const selected = ref<Cell[]>([]);
function click(cell: Cell) {
  if (!room.value?.pieces.some(piece => piece.x === cell.x && piece.y === cell.y)) return;
  const index = selected.value.findIndex(other => other.x === cell.x && other.y === cell.y);
  if (index >= 0) selected.value.splice(index, 1);
  else if (selected.value.length < 4) selected.value.push(cell);
}
</script>
<template>
  <div v-if="room?.arena" class="game-layout">
    <ArcadePanel><GameBoard :arena="room.arena" :pieces="room.pieces" :selected="selected" :interactive="isMyTurn && !busy" @cell="click" /></ArcadePanel>
    <ArcadePanel title="A little breathing room" eyebrow="RECOVERY">
      <p class="muted">{{ isMyTurn ? 'Remove up to four nodes, then take your usual turn. Removing none is allowed.' : 'The next player may remove up to four nodes before continuing.' }}</p>
      <template v-if="isMyTurn"><p>{{ selected.length }} / 4 selected</p><button class="button primary" data-testid="commit-recovery" :disabled="busy" @click="command({ type: 'recover', cells: selected })">{{ selected.length ? `Remove ${selected.length} and continue` : 'Keep board and continue' }}</button></template>
    </ArcadePanel>
  </div>
</template>

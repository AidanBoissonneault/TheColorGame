<script setup lang="ts">
import { computed, ref } from "vue";
import { MAX_RECOVERY_REMOVALS, type Cell } from "@byaidan/sdk/board";
import { useRoom } from "../../composables/useRoom";
import { useCompactLayout } from "../../composables/useCompactLayout";
import ArcadePanel from "../ui/ArcadePanel.vue";
import GameBoard from "../board/GameBoard.vue";
const { room, command, busy, isMyTurn } = useRoom();
const compact = useCompactLayout();
const selected = ref<Cell[]>([]);
const required = computed(() => Math.min(MAX_RECOVERY_REMOVALS, room.value?.pieces.length ?? 0));
const actor = computed(() => room.value?.players.find(p => p.id === room.value?.currentPlayerId)?.name);
function click(cell: Cell) {
  if (
    !room.value?.pieces.some(
      (piece) => piece.x === cell.x && piece.y === cell.y,
    )
  )
    return;
  const index = selected.value.findIndex(
    (other) => other.x === cell.x && other.y === cell.y,
  );
  if (index >= 0) selected.value.splice(index, 1);
  else if (selected.value.length < required.value) selected.value.push(cell);
}
</script>
<template>
  <div v-if="room?.arena" class="game-layout room-workspace recovery-workspace">
    <ArcadePanel class="game-board-panel"
      ><GameBoard
        :arena="room.arena"
        :pieces="room.pieces"
        :selected="selected"
        :interactive="isMyTurn && !busy"
        @cell="click"
    /></ArcadePanel>
    <ArcadePanel class="phase-controls-panel" title="Before placement">
      <p class="muted">
        {{ isMyTurn ? "You" : actor }} must remove {{ required }}
        {{ required === 1 ? "node" : "nodes" }}, then place two on the same clock.
      </p>
      <template v-if="isMyTurn"
        ><Teleport to="#phase-action-dock" :disabled="!compact"
          ><div
            class="phase-dock-content recovery-action-dock"
            data-testid="phase-controls"
          >
            <p v-if="!compact">{{ selected.length }} / {{ required }} selected</p>
            <button
              class="button primary"
              data-testid="commit-recovery"
              :disabled="busy || selected.length !== required"
              @click="command({ type: 'recover', cells: selected })"
            >
              {{ required ? `Remove ${selected.length}/${required}` : "Continue" }}
            </button>
          </div></Teleport
        ></template
      >
    </ArcadePanel>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { Cell } from "@color-link/shared";
import { useRoom } from "../../composables/useRoom";
import { useCompactLayout } from "../../composables/useCompactLayout";
import ArcadePanel from "../ui/ArcadePanel.vue";
import GameBoard from "../board/GameBoard.vue";
const { room, command, busy, isMyTurn } = useRoom();
const compact = useCompactLayout();
const selected = ref<Cell[]>([]);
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
  else if (selected.value.length < 4) selected.value.push(cell);
}
</script>
<template>
  <div v-if="room?.arena" class="game-layout room-workspace recovery-workspace">
    <ArcadePanel class="game-board-panel"
      ><GameBoard
        :arena="room.arena"
        :pieces="[
          ...room.pieces,
          ...(room.submittedProof?.proof.partners ?? []),
        ]"
        :paths="room.submittedProof?.proof.paths ?? []"
        :selected="selected"
        :interactive="isMyTurn && !busy"
        @cell="click"
    /></ArcadePanel>
    <ArcadePanel class="phase-controls-panel" title="Remove up to 4 nodes">
      <p class="muted">
        {{
          isMyTurn
            ? "Remove up to four nodes, then take your usual turn. Removing none is allowed."
            : "The next player may remove up to four nodes before continuing."
        }}
      </p>
      <template v-if="isMyTurn"
        ><Teleport to="#phase-action-dock" :disabled="!compact"
          ><div
            class="phase-dock-content recovery-action-dock"
            data-testid="phase-controls"
          >
            <p v-if="!compact">{{ selected.length }} / 4 selected</p>
            <button
              class="button primary"
              data-testid="commit-recovery"
              aria-label="Confirm removals and continue"
              :disabled="busy"
              @click="command({ type: 'recover', cells: selected })"
            >
              {{
                compact
                  ? "Confirm"
                  : selected.length
                    ? `Remove ${selected.length} and continue`
                    : "Keep board and continue"
              }}
            </button>
          </div></Teleport
        ></template
      >
    </ArcadePanel>
  </div>
</template>

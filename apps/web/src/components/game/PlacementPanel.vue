<script setup lang="ts">
import { useRoom } from '../../composables/useRoom';
import { usePlacement } from '../../composables/usePlacement';
import { useCompactLayout } from '../../composables/useCompactLayout';
import ArcadePanel from '../ui/ArcadePanel.vue';
import TokenPicker from './TokenPicker.vue';
import GameBoard from '../board/GameBoard.vue';

const compact = useCompactLayout();
const { room, command, busy, isMyTurn } = useRoom();
const { color, draft, error, required, pieces, counts, click, dropToken, validate, reset } = usePlacement(room);
async function commit() { if (validate() && await command({ type: 'place', pieces: draft.value })) reset(); }
</script>

<template>
  <div v-if="room?.arena" class="game-layout room-workspace placement-workspace">
    <ArcadePanel class="game-board-panel"><GameBoard :arena="room.arena" :pieces="pieces" :selected="draft" :interactive="isMyTurn && !busy" :token-drops="isMyTurn && !busy" @cell="click" @token-drop="dropToken($event.color, $event.cell)" /></ArcadePanel>
    <ArcadePanel class="phase-controls-panel" :title="isMyTurn ? 'Your turn' : 'Waiting for turn'">
      <p class="muted phase-instructions">{{ isMyTurn ? `Place ${required} ${required === 1 ? 'piece' : 'pieces of different colors'}. Drafts stay on your screen until committed.` : 'Your rival is placing their pieces. Every committed move appears here live.' }}</p>
      <template v-if="isMyTurn">
        <Teleport to="#phase-action-dock" :disabled="!compact">
          <div class="phase-dock-content placement-action-dock" data-testid="phase-controls">
            <div class="placement-token-state"><TokenPicker v-model="color" :counts="counts" :disabled="busy" drag-to-board /><p class="small">{{ draft.length }} / {{ required }} placed</p></div>
            <p v-if="error" class="error-message placement-error" role="alert">{{ error }}</p>
            <div class="placement-actions" data-testid="placement-actions">
              <button class="button primary" data-testid="commit-turn" :disabled="busy || draft.length !== required" @click="commit">Commit turn</button>
              <button class="button secondary" :disabled="busy || !draft.length" @click="reset">Clear draft</button>
              <button class="button warning" data-testid="challenge" :disabled="busy || !room.previousPlayerId" @click="command({ type: 'challenge' })">Challenge</button>
            </div>
          </div>
        </Teleport>
      </template>
      <div class="notice small phase-instructions">Connect matching colors with paths of at least 6 cells. Paths may never cross or share a tile.</div>
    </ArcadePanel>
  </div>
</template>

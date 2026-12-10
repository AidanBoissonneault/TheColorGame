<script setup lang="ts">
import { computed } from 'vue';
import { useLivePreview } from '../../composables/useLivePreview';
import { PALETTE } from '@color-link/shared';
import { useRoom } from '../../composables/useRoom';
import { usePlacement } from '../../composables/usePlacement';
import { useCompactLayout } from '../../composables/useCompactLayout';
import ArcadePanel from '../ui/ArcadePanel.vue';
import TokenPicker from './TokenPicker.vue';
import GameBoard from '../board/GameBoard.vue';

const compact = useCompactLayout();
const { room, command, busy, isMyTurn, preview } = useRoom();
const { color, draft, error, required, pieces, counts, click, dropToken, validate, reset } = usePlacement(room);
const available = computed(() => PALETTE.filter(item => (counts.value[item.id] ?? 0) < 2 && !draft.value.some(piece => piece.color === item.id)).map(item => item.id));
const shownPieces = computed(() => isMyTurn.value ? pieces.value : [...(room.value?.pieces ?? []), ...(preview.value?.pieces ?? [])]);
const acceptedProof = computed(() => !draft.value.length && !preview.value?.pieces?.length ? room.value?.submittedProof?.proof : null);
const boardPieces = computed(() => [...shownPieces.value, ...(acceptedProof.value?.partners ?? [])]);
useLivePreview(() => isMyTurn.value && room.value?.phase === 'playing', () => ({ pieces: draft.value }));
async function commit() { if (validate() && await command({ type: 'place', pieces: draft.value })) reset(); }
</script>

<template>
  <div v-if="room?.arena" class="game-layout room-workspace placement-workspace">
    <ArcadePanel class="game-board-panel"><GameBoard :arena="room.arena" :pieces="boardPieces" :paths="acceptedProof?.paths ?? []" :selected="draft" :interactive="isMyTurn && !busy" :token-drops="isMyTurn && !busy" @cell="click" @token-drop="dropToken($event.color, $event.cell)" /></ArcadePanel>
    <ArcadePanel class="phase-controls-panel" :title="isMyTurn ? 'Your turn' : 'Waiting for turn'">
      <p class="muted phase-instructions">{{ isMyTurn ? `Place ${required} ${required === 1 ? 'piece' : 'pieces of different colors'}. Your draft is visible to everyone. Confirm when ready.` : 'Your rival is placing their pieces. Their draft appears here live.' }}</p>
      <template v-if="isMyTurn">
        <Teleport to="#phase-action-dock" :disabled="!compact">
          <div class="phase-dock-content placement-action-dock" data-testid="phase-controls">
            <div class="placement-token-state"><TokenPicker v-model="color" topbar :ids="available" :counts="counts" :disabled="busy" drag-to-board /><p class="small">{{ draft.length }} / {{ required }} placed</p></div>
            <p v-if="error" class="error-message placement-error" role="alert">{{ error }}</p>
            <div class="placement-actions" data-testid="placement-actions">
              <button class="button primary" data-testid="commit-turn" :disabled="busy || draft.length !== required" @click="commit" :aria-label="compact ? 'Confirm turn' : undefined">{{ compact ? '✓' : 'Confirm turn' }}</button>
            </div>
          </div>
        </Teleport>
      <Teleport to="#topbar-tools" :disabled="!compact"><details class="turn-tools" :open="!compact"><summary aria-label="Turn options">•••</summary><div class="turn-tools-menu" @click="compact && ($event.target as Element).closest('button:not(:disabled)') && ($event.currentTarget as Element).closest('details')?.removeAttribute('open')"><button class="button secondary" data-testid="clear-draft" :disabled="busy || !draft.length" @click="reset">Clear draft</button><button class="button warning" data-testid="challenge" :disabled="busy || !room.previousPlayerId" @click="command({ type: 'challenge' })">Challenge</button></div></details></Teleport>
      </template>
      <div class="notice small phase-instructions">Connect matching colors with paths of at least 6 cells. Paths may never cross or share a tile.</div>
    </ArcadePanel>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { colorHex } from '@color-link/shared';
import { useRoom } from '../../composables/useRoom';
import { useProof } from '../../composables/useProof';
import { useCompactLayout } from '../../composables/useCompactLayout';
import ArcadePanel from '../ui/ArcadePanel.vue';
import TokenPicker from './TokenPicker.vue';
import GameBoard from '../board/GameBoard.vue';
const { room, session, command, busy } = useRoom();
const compact = useCompactLayout();
const { draft, color, mode, error, dirty, pieces, represented, click, beginPathStroke, movePathStroke, endPathStroke, cancelPathStroke, dropPartner, clearColor, reset, validate } = useProof(room);
const defending = computed(() => room.value?.challenge?.defenderId === session.value?.playerId);
const shownProof = computed(() => defending.value ? draft.value : room.value?.proof);
const shownPieces = computed(() => defending.value ? pieces.value : [...(room.value?.pieces ?? []), ...(room.value?.proof?.partners ?? [])]);
async function save() { if (await command({ type: 'save_proof', proof: draft.value })) dirty.value = false; }
async function submit() { if (validate()) await command({ type: 'submit_proof', proof: draft.value }); }
</script>
<template>
  <div v-if="room?.arena" class="game-layout room-workspace proof-workspace">
    <ArcadePanel class="game-board-panel"><GameBoard :arena="room.arena" :pieces="shownPieces" :paths="shownProof?.paths ?? []" :interactive="defending && !busy" :gestures="defending && !busy && mode === 'path'" :token-drops="defending && !busy && mode === 'partner'" @cell="click" @stroke-start="beginPathStroke" @stroke-move="movePathStroke" @stroke-end="endPathStroke" @stroke-cancel="cancelPathStroke" @token-drop="dropPartner($event.color, $event.cell)" /></ArcadePanel>
    <ArcadePanel class="phase-controls-panel" :title="defending ? 'Prove connections' : 'Proof in progress'">
      <template v-if="defending">
        <p class="muted phase-instructions">Place missing partners, then draw each path tile by tile. Every path needs at least 6 cells. Save to share progress with your rival.</p>
        <Teleport to="#phase-action-dock" :disabled="!compact">
          <div class="phase-dock-content proof-action-dock" data-testid="phase-controls">
            <TokenPicker v-model="color" :ids="represented" :disabled="busy" drag-to-board />
            <div class="segmented proof-tools" role="group" aria-label="Proof tool"><button :aria-pressed="mode === 'path'" data-testid="draw-path" @click="mode = 'path'">Draw path</button><button :aria-pressed="mode === 'partner'" data-testid="place-partner" @click="mode = 'partner'">Place partner</button></div>
            <p v-if="error" class="error-message" role="alert">{{ error }}</p>
            <div class="proof-primary-actions"><button class="button primary" data-testid="submit-proof" :disabled="busy" @click="submit">Submit proof</button><button class="button secondary" data-testid="save-proof" :disabled="busy" @click="save">Save{{ dirty ? ' · unsaved' : '' }}</button></div>
          </div>
        </Teleport>
        <Teleport to="#phase-action-dock" :disabled="!compact">
          <details class="proof-details proof-details-dock" :open="!compact"><summary>Paths and tools</summary>
            <ul class="path-list"><li v-for="path in draft.paths" :key="path.color"><span class="palette-chip path-swatch" :style="{ '--piece-color': colorHex(path.color) }" role="img" :aria-label="`Color ${path.color}`"></span><span>{{ path.cells.length }} cells</span></li></ul>
            <div class="actions"><button class="button quiet" @click="clearColor">Clear this path</button><button class="button quiet" @click="reset">Reset proof</button></div>
          </details>
        </Teleport>
      </template>
      <p v-else class="muted">The previous mover must prove every represented color can connect. Saved proof progress appears on the board.</p>
    </ArcadePanel>
  </div>
</template>

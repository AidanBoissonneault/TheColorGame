<script setup lang="ts">
import { useRoom } from '../../composables/useRoom';
import { usePlacement } from '../../composables/usePlacement';
import ArcadePanel from '../ui/ArcadePanel.vue';
import ColorPalette from '../ui/ColorPalette.vue';
import GameBoard from '../board/GameBoard.vue';
const { room, command, busy, isMyTurn } = useRoom();
const { color, draft, error, required, pieces, counts, click, validate, reset } = usePlacement(room);
async function commit() { if (validate() && await command({ type: 'place', pieces: draft.value })) reset(); }
</script>
<template>
  <div v-if="room?.arena" class="game-layout">
    <ArcadePanel><GameBoard :arena="room.arena" :pieces="pieces" :selected="draft" :interactive="isMyTurn && !busy" @cell="click" /></ArcadePanel>
    <ArcadePanel :title="isMyTurn ? 'Your move' : 'Watch the board'" :eyebrow="`TURN ${room.turnNumber + 1}`">
      <p class="muted">{{ isMyTurn ? `Place ${required} ${required === 1 ? 'piece' : 'pieces of different colors'}. Drafts stay on your screen until committed.` : 'Your rival is placing their pieces. Every committed move appears here live.' }}</p>
      <template v-if="isMyTurn">
        <ColorPalette v-model="color" :counts="counts" :disabled="busy" />
        <p class="small">{{ draft.length }} / {{ required }} placed <span v-if="draft.length">· {{ draft.map(piece => piece.color).join(' + ') }}</span></p>
        <p v-if="error" class="error-message" role="alert">{{ error }}</p>
        <div class="stack"><button class="button primary" data-testid="commit-turn" :disabled="busy || draft.length !== required" @click="commit">Commit turn</button><button class="button secondary" :disabled="busy || !draft.length" @click="reset">Clear draft</button><button class="button warning" data-testid="challenge" :disabled="busy || !room.previousPlayerId" @click="command({ type: 'challenge' })">Declare impossible</button></div>
      </template>
      <div class="notice small">Connect matching colors with paths of at least 6 cells. Paths may never cross or share a tile.</div>
    </ArcadePanel>
  </div>
</template>

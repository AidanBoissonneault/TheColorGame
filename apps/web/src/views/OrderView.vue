<script setup lang="ts">
import { computed } from 'vue';
import { useRoom } from '../composables/useRoom';
import ArcadePanel from '../components/ui/ArcadePanel.vue';
import GameBoard from '../components/board/GameBoard.vue';
const { room, session, command, busy } = useRoom();
const chooser = computed(() => room.value?.players.find(player => player.id === room.value?.chooserId));
</script>
<template>
  <div v-if="room?.arena" class="two-column">
    <ArcadePanel :title="room.arena.name" eyebrow="ARENA SELECTED"><GameBoard :arena="room.arena" :pieces="room.pieces" /></ArcadePanel>
    <ArcadePanel :title="chooser?.id === session?.playerId ? 'You choose the opening move' : `${chooser?.name} chooses the opening move`" eyebrow="FIRST OR SECOND?">
      <template v-if="chooser?.id === session?.playerId"><p class="muted">The opening player places one piece. Every turn after that places two different colors.</p><div class="stack"><button v-for="player in room.players" :key="player.id" class="button primary" :data-testid="`choose-first-${player.id}`" :disabled="busy" @click="command({ type: 'choose_order', firstPlayerId: player.id })">{{ player.name }} goes first{{ player.id === session?.playerId ? ' (you)' : '' }}</button></div></template>
      <p v-else class="muted">The board is ready. Waiting for {{ chooser?.name }} to choose who starts.</p>
    </ArcadePanel>
  </div>
</template>

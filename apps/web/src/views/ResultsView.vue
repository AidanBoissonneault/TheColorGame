<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoom } from '../composables/useRoom';
import ArcadePanel from '../components/ui/ArcadePanel.vue';
import GameBoard from '../components/board/GameBoard.vue';
import ReplayViewer from '../components/game/ReplayViewer.vue';
const { room, session, leave } = useRoom();
const winner = computed(() => room.value?.players.find(player => player.id === room.value?.winnerId));
const showReplay = ref(false);
</script>
<template>
  <div v-if="room" class="stack"><div class="two-column">
    <ArcadePanel :title="winner?.id === session?.playerId ? 'Victory is yours.' : `${winner?.name ?? 'A player'} wins.`" eyebrow="GAME COMPLETE"><p class="hero-copy">{{ winner?.id === session?.playerId ? 'You are the last player standing.' : 'The arena has its champion. Ready for another challenge?' }}</p><p data-testid="winner" class="winner-name">{{ winner?.name }}</p><button class="button primary" data-testid="new-game" @click="leave">Back to arcade</button></ArcadePanel>
    <ArcadePanel v-if="room.arena" title="The final board"><GameBoard :arena="room.arena" :pieces="room.pieces" :paths="room.proof?.paths ?? []" /></ArcadePanel>
  </div><ArcadePanel title="Every move, remembered" eyebrow="GAME HISTORY"><button class="button secondary" data-testid="open-replay" @click="showReplay = !showReplay">{{ showReplay ? 'Hide replay' : 'Watch replay' }}</button><ReplayViewer v-if="showReplay && session" :session="session" /></ArcadePanel></div>
</template>

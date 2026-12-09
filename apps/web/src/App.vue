<script setup lang="ts">
import { onMounted } from 'vue';
import { useRoom } from './composables/useRoom';
import HomeView from './views/HomeView.vue';
import LobbyView from './views/LobbyView.vue';
import ArenaView from './views/ArenaView.vue';
import OrderView from './views/OrderView.vue';
import GameView from './views/GameView.vue';
import ResultsView from './views/ResultsView.vue';
const { room, busy, error, connection, restore } = useRoom();
onMounted(restore);
</script>
<template>
  <div class="app-shell">
    <header class="site-header"><a class="wordmark" href="/" aria-label="Color Link home"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>COLOR<span>LINK</span></a><div class="header-meta"><span v-if="room" class="header-room">ROOM <b>{{ room.code }}</b></span><span v-if="room" class="connection" :class="{ live: connection === 'Live' }" role="status">{{ connection }}</span><span v-else class="small muted">BUILD · PLACE · PROVE</span></div></header>
    <main :aria-busy="busy">
      <div v-if="error" class="error-banner" role="alert" data-testid="server-error">{{ error }}<button class="button quiet" aria-label="Dismiss error" @click="error = ''">×</button></div>
      <HomeView v-if="!room" />
      <LobbyView v-else-if="room.phase === 'lobby'" />
      <ArenaView v-else-if="room.phase === 'arena_submission'" />
      <OrderView v-else-if="room.phase === 'order_choice'" />
      <ResultsView v-else-if="room.phase === 'finished'" />
      <GameView v-else />
    </main>
    <footer class="site-footer"><span>COLOR LINK</span><span>One board. Every move matters.</span></footer>
  </div>
</template>

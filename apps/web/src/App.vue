<script setup lang="ts">
import { onMounted } from 'vue';
import { useRoom } from './composables/useRoom';
import ViewerView from './views/ViewerView.vue';
import HomeView from './views/HomeView.vue';
import LobbyView from './views/LobbyView.vue';
import ArenaView from './views/ArenaView.vue';
import OrderView from './views/OrderView.vue';
import GameView from './views/GameView.vue';
import ResultsView from './views/ResultsView.vue';
import LegalView from './views/LegalView.vue';
import { getLegalPage } from './services/legal';
import RoomTopBar from './components/room/RoomTopBar.vue';
import RoomBottomDock from './components/room/RoomBottomDock.vue';
const { room, session, busy, error, connection, restore } = useRoom();
const legalPage = getLegalPage(location.pathname);
onMounted(() => { if (!legalPage) void restore(); });
</script>
<template>
  <div class="app-shell" :class="{ 'room-app-shell': !!room, 'menu-app-shell': !room || (room.phase === 'lobby' && !session?.viewer), 'viewer-app-shell': !!session?.viewer }">
    <header v-if="room" class="site-header"><a class="wordmark" href="/" aria-label="The Color Game ByAidan home">The Color Game <small>ByAidan</small></a><div class="header-meta"><span class="header-room">ROOM <b>{{ room.code }}</b></span><span class="connection" :class="{ live: connection === 'Live' }" role="status">{{ connection }}</span><div id="desktop-topbar"></div></div></header>
    <RoomTopBar v-if="room && !session?.viewer" />
    <RoomBottomDock v-if="room && !session?.viewer" />
    <main :class="{ 'room-main': !!room }" :aria-busy="busy">
      <div v-if="error" class="error-banner" role="alert" data-testid="server-error">{{ error }}<button class="button quiet" aria-label="Dismiss error" @click="error = ''">×</button></div>
      <Transition name="screen" mode="out-in"><LegalView v-if="legalPage" :page="legalPage" />
      <HomeView v-else-if="!room" />
      <ViewerView v-else-if="session?.viewer" />
      <LobbyView v-else-if="room.phase === 'lobby'" />
      <ArenaView v-else-if="room.phase === 'arena_submission'" />
      <OrderView v-else-if="room.phase === 'order_choice'" />
      <ResultsView v-else-if="room.phase === 'finished'" />
      <GameView v-else /></Transition>
    </main>
    <nav v-if="!room" class="legal-links" aria-label="Legal"><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav>
  </div>
</template>

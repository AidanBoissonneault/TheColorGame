<script setup lang="ts">
import { onMounted } from "vue";
import { useRoom } from "./composables/useRoom";
import ViewerView from "./views/ViewerView.vue";
import HomeView from "./views/HomeView.vue";
import LobbyView from "./views/LobbyView.vue";
import ArenaView from "./views/ArenaView.vue";
import OrderView from "./views/OrderView.vue";
import GameView from "./views/GameView.vue";
import ResultsView from "./views/ResultsView.vue";
import LegalView from "./views/LegalView.vue";
import { getLegalPage } from "./services/legal";
import RoomTopBar from "./components/room/RoomTopBar.vue";
import RoomBottomDock from "./components/room/RoomBottomDock.vue";
import AmbientBackground from "./components/ui/AmbientBackground.vue";
const { room, session, busy, error, connection, restore } = useRoom();
const legalPage = getLegalPage(location.pathname);
onMounted(() => {
  if (!legalPage) void restore();
});
let departingScreen: HTMLElement | null = null;
function captureScreen(element: Element) {
  departingScreen?.remove();
  const source = element as HTMLElement;
  const rect = source.getBoundingClientRect();
  const snapshot = source.cloneNode(true) as HTMLElement;
  // Keep the last rendered screen visible even if its live room state changes.
  snapshot.querySelectorAll("[id], [data-testid]").forEach((node) => {
    node.removeAttribute("id");
    node.removeAttribute("data-testid");
  });
  snapshot.removeAttribute("id");
  snapshot.removeAttribute("data-testid");
  snapshot.setAttribute("aria-hidden", "true");
  snapshot.inert = true;
  snapshot.classList.add("screen-snapshot");
  Object.assign(snapshot.style, {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  });
  source.parentElement?.appendChild(snapshot);
  source.style.visibility = "hidden";
  departingScreen = snapshot;
}
function clearScreenSnapshot(element: Element) {
  departingScreen?.remove();
  departingScreen = null;
  (element as HTMLElement).style.visibility = "";
}
</script>
<template>
  <AmbientBackground />
  <div
    class="app-shell"
    :class="{
      'room-app-shell': !!room,
      'menu-app-shell': !room || (room.phase === 'lobby' && !session?.viewer),
      'viewer-app-shell': !!session?.viewer,
    }"
  >
    <header v-if="room" class="site-header">
      <a class="wordmark" href="/" aria-label="The Color Game ByAidan home"
        >The Color Game <small>ByAidan</small></a
      >
      <div class="header-meta">
        <span class="header-room"
          >ROOM <b>{{ room.code }}</b></span
        ><span
          class="connection"
          :class="{ live: connection === 'Live' }"
          role="status"
          >{{ connection }}</span
        >
        <div id="desktop-topbar"></div>
      </div>
    </header>
    <RoomBottomDock v-if="room && !session?.viewer" />
    <RoomTopBar v-if="room && !session?.viewer" />
    <main :class="{ 'room-main': !!room }" :aria-busy="busy">
      <div
        v-if="error"
        class="error-banner"
        role="alert"
        data-testid="server-error"
      >
        {{ error
        }}<button
          class="button quiet"
          aria-label="Dismiss error"
          @click="error = ''"
        >
          ×
        </button>
      </div>
      <Transition
        name="screen"
        mode="out-in"
        @before-leave="captureScreen"
        @after-leave="clearScreenSnapshot"
        @leave-cancelled="clearScreenSnapshot"
        ><LegalView v-if="legalPage" :page="legalPage" />
        <HomeView v-else-if="!room" />
        <ViewerView v-else-if="session?.viewer" />
        <LobbyView v-else-if="room.phase === 'lobby'" />
        <ArenaView v-else-if="room.phase === 'arena_submission'" />
        <OrderView v-else-if="room.phase === 'order_choice'" />
        <ResultsView v-else-if="room.phase === 'finished'" />
        <GameView v-else
      /></Transition>
    </main>
    <nav v-if="!room" class="legal-links" aria-label="Legal">
      <a href="/privacy">Privacy</a><a href="/terms">Terms</a>
    </nav>
  </div>
</template>

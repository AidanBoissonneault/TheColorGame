<script setup lang="ts">
import StatsPage from "../../../packages/ui/src/components/ui/StatsPage.vue";
import PatchNotes from "../../../packages/ui/src/components/ui/PatchNotes.vue";
import GamesHeader from "../../../packages/ui/src/components/ui/GamesHeader.vue";
import ByAidan from "../../../packages/ui/src/components/ui/ByAidan.vue";
import ErrorBanner from "./components/ui/ErrorBanner.vue";
import { colorHex, PALETTE } from "@byaidan/sdk/visuals";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { usePresence } from "../../../packages/ui/src/composables/usePresence";
import { useRoom } from "./composables/useRoom";
import ViewerView from "./views/ViewerView.vue";
import HomeView from "./views/HomeView.vue";
import LobbyView from "./views/LobbyView.vue";
import ArenaView from "./views/ArenaView.vue";
import OrderView from "./views/OrderView.vue";
import GameView from "./views/GameView.vue";

import RoomTopBar from "./components/room/RoomTopBar.vue";
import RoomBottomDock from "./components/room/RoomBottomDock.vue";
import AmbientBackground from "../../../packages/ui/src/components/ui/AmbientBackground.vue";
const { room, session, busy, error, connection, restore } = useRoom();
const player = ref<{ name: string; username: string } | null>(null);
usePresence(player, () => session.value?.viewer ? "" : room.value?.code ?? "");
const menu = computed(() => !room.value || (room.value.phase === "lobby" && !session.value?.viewer));
const hash = ref(location.hash);
const notes = computed(() => hash.value === "#patch-notes");
const stats = computed(() => hash.value === "#stats");
const showingPage = computed(() => notes.value || stats.value);
function syncPage() {
  hash.value = location.hash;
  if (!menu.value && showingPage.value) {
    history.replaceState(history.state, "", location.pathname + location.search);
    hash.value = "";
  }
}
watch(menu, syncPage);
onUnmounted(() => window.removeEventListener("hashchange", syncPage));
const currentColor = computed(() => {
  const player = room.value?.players.find(
    (player) => player.id === room.value?.currentPlayerId,
  );
  if (player?.icon) return colorHex(player.icon);
  return player ? PALETTE[player.seat % PALETTE.length]?.color : undefined;
});
onMounted(() => {
  window.addEventListener("hashchange", syncPage);
  void restore();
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
  <AmbientBackground :current-color="currentColor" />
  <div
    class="app-shell"
    :class="{
      'page-shell': !room || showingPage,
      'room-app-shell': !!room && !showingPage,
      'menu-app-shell': menu,
      'viewer-app-shell': !!session?.viewer,
    }"
  >
    <GamesHeader v-if="menu" :lobby="room?.code" :stats="stats" :notes="notes" v-model="player" game="color" />
    <header v-else-if="room" class="site-header">
      <a class="wordmark" href="/" aria-label="The Color Game ByAidan home"
        >The Color Game<span class="game-period">.</span> <small><ByAidan /></small></a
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
    <RoomBottomDock v-if="room && !session?.viewer" v-show="!showingPage" />
    <RoomTopBar v-if="!menu && !session?.viewer" />
    <main v-if="notes"><PatchNotes game="color" :lobby="!!room" /></main>
    <main v-else-if="stats"><StatsPage game="color" :lobby="!!room" :username="player?.username" /></main>
    <main v-show="!showingPage" :class="{ 'room-main': !!room }" :aria-busy="busy">
      <ErrorBanner v-model="error" data-testid="server-error" />
      <Transition
        name="screen"
        mode="out-in"
        @before-leave="captureScreen"
        @after-leave="clearScreenSnapshot"
        @leave-cancelled="clearScreenSnapshot"
        ><HomeView v-if="!room" :player="player" />
        <ViewerView v-else-if="session?.viewer" />
        <LobbyView v-else-if="room.phase === 'lobby'" />
        <ArenaView v-else-if="room.phase === 'arena_submission'" />
        <OrderView v-else-if="room.phase === 'order_choice'" />

        <GameView v-else
      /></Transition>
    </main>
    <footer v-if="!room">
      <nav class="legal-links" aria-label="Footer">
        <a href="/">All games</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a>
        <a href="https://byaidan.com">not games</a>
      </nav>
    </footer>
  </div>
</template>

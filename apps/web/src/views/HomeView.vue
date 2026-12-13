<script setup lang="ts">
import ByAidan from "../components/ui/ByAidan.vue";
import AccountMenu from "../components/ui/AccountMenu.vue";
import { ref } from "vue";
import { useRoom } from "../composables/useRoom";
import GameRules from "../components/ui/GameRules.vue";
import PatchNotes from "../components/ui/PatchNotes.vue";
import SoloSetup from "../solo/SoloSetup.vue";
import MenuActionForm from "../components/ui/MenuActionForm.vue";
const { create, join, watchRoom, busy } = useRoom();
const joinCode = ref(
  (new URLSearchParams(location.search).get("room") ?? "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 3),
);
type RoomAction = "create" | "join" | "watch";
type MenuTab = RoomAction | "patch" | "local";
const tab = ref<MenuTab>(joinCode.value ? "join" : "create");
function submit(mode: MenuTab) {
  if (mode === "patch" || mode === "local") return;
  return mode === "create"
    ? create(player.value?.name ?? name.value)
    : mode === "watch"
      ? watchRoom(joinCode.value)
      : join(joinCode.value, player.value?.name ?? name.value);
}
function deactivate(element: Element) {
  (element as HTMLElement).inert = true;
  element
    .querySelectorAll(".slot-reel")
    .forEach((reel) =>
      reel.getAnimations().forEach((animation) => animation.pause()),
    );
}
const name = ref("");
const player = ref<{ name: string; username: string } | null>(null);
const reelStart = ref<string | undefined>();
const spinReels = ref(true);
const reelDelay = ref(0);
function selectTab(next: MenuTab) {
  if (next === tab.value) return;
  reelStart.value =
    tab.value === "create" ? "COLOR!" : joinCode.value.padEnd(3, "?") + "OR!";
  spinReels.value =
    tab.value !== "patch" &&
    tab.value !== "local" &&
    (tab.value === "create") !== (next === "create");
  reelDelay.value = spinReels.value ? 700 : 0;
  tab.value = next;
}
</script>
<template>
  <div class="game-menu">
    <AccountMenu v-model="player" game="color" />
    <h1 class="menu-title">
      <span class="title-the">The</span> <span class="title-color">Color</span
      >{{ " " }} <span class="title-game">Game</span> <small><a href="https://games.byaidan.com"><ByAidan /></a></small>
    </h1>
    <div class="menu-layout">
      <section class="menu-card">
        <div class="menu-tabs" role="tablist" aria-label="Main menu">
          <button
            id="create-tab"
            role="tab"
            :aria-selected="tab === 'create'"
            aria-controls="room-form"
            @click="selectTab('create')"
          >
            Create room</button
          ><button
            id="join-tab"
            data-testid="join-tab"
            role="tab"
            :aria-selected="tab === 'join'"
            aria-controls="room-form"
            @click="selectTab('join')"
          >
            Join room</button
          ><button
            id="watch-tab"
            data-testid="watch-tab"
            role="tab"
            :aria-selected="tab === 'watch'"
            aria-controls="room-form"
            @click="selectTab('watch')"
          >
            Watch room
          </button>
          <button
            role="tab"
            id="local-tab"
            aria-controls="room-form"
            :aria-selected="tab === 'local'"
            @click="selectTab('local')"
          >
            Local
          </button>
          <button
            id="patch-tab"
            role="tab"
            :aria-selected="tab === 'patch'"
            aria-controls="room-form"
            @click="selectTab('patch')"
          >
            Patch notes
          </button>
        </div>
        <div
          id="room-form"
          class="menu-card-body"
          role="tabpanel"
          :aria-labelledby="`${tab}-tab`"
        >
          <Transition name="menu-slide" @before-leave="deactivate"
            ><PatchNotes v-if="tab === 'patch'" />
            <SoloSetup v-else-if="tab === 'local'" />
            <MenuActionForm
              v-else
              :key="tab"
              :mode="tab"
              :player="player"
              :reel-start="reelStart"
              :spin-reels="spinReels"
              :reel-delay="reelDelay"
              v-model:name="name"
              v-model:code="joinCode"
              :busy="busy"
              @friend="(code, watch) => watch ? watchRoom(code) : join(code, player!.name)"
              @submit="submit(tab)"
          /></Transition>
        </div>
      </section>
      <GameRules :solo="tab === 'local'" />
    </div>
  </div>
</template>
<style scoped>
.menu-tabs button {
  min-width: 0;
  padding-inline: 2px;
  white-space: normal;
  text-wrap: balance;
}
@media (max-width: 480px) {
  .menu-tabs {
    gap: 5px;
  }
}
</style>

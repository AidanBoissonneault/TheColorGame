<script setup lang="ts">
import { ref } from "vue";
import { useRoom } from "../composables/useRoom";
import GameRules from "../components/ui/GameRules.vue";
import SoloSetup from "../solo/SoloSetup.vue";
import MenuActionForm from "../components/ui/MenuActionForm.vue";
const { create, join, watchRoom, busy } = useRoom();
const joinCode = ref(
  (new URLSearchParams(location.search).get("room") ?? "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 3),
);
type MenuTab = "create" | "join" | "local";
const tab = ref<MenuTab>(joinCode.value ? "join" : "create");
function submit(mode: MenuTab) {
  if (mode === "local") return;
  return mode === "create"
    ? create(props.player?.name ?? name.value)
    : join(joinCode.value, props.player?.name ?? name.value);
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
const props = defineProps<{ player: { name: string; username: string } | null }>();
const reelStart = ref<string | undefined>();
const spinReels = ref(true);
const reelDelay = ref(0);
function selectTab(next: MenuTab) {
  if (next === tab.value) return;
  reelStart.value =
    tab.value === "create" ? "COLOR!" : joinCode.value.padEnd(3, "?") + "OR!";
  spinReels.value =
    tab.value !== "local" &&
    (tab.value === "create") !== (next === "create");
  reelDelay.value = spinReels.value ? 700 : 0;
  tab.value = next;
}
</script>
<template>
  <div class="game-menu">
    <h1 class="menu-title">
      <span class="title-the">The</span> <span class="title-color">Color</span
      >{{ " " }} <span class="title-game">Game<span class="game-period">.</span></span>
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
          >
          <button
            role="tab"
            id="local-tab"
            aria-controls="room-form"
            :aria-selected="tab === 'local'"
            @click="selectTab('local')"
          >
            Local
          </button>
        </div>
        <div
          id="room-form"
          class="menu-card-body"
          role="tabpanel"
          :aria-labelledby="`${tab}-tab`"
        >
          <Transition name="menu-slide" @before-leave="deactivate"
            ><SoloSetup v-if="tab === 'local'" />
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

<script setup lang="ts">
import { ref } from "vue";
import { useRoom } from "../composables/useRoom";
import GameRules from "../components/ui/GameRules.vue";
import MenuActionForm from "../components/ui/MenuActionForm.vue";
const { create, join, watchRoom, busy } = useRoom();
const joinCode = ref(new URLSearchParams(location.search).get("room") ?? "");
const tab = ref<"create" | "join" | "watch">(
  joinCode.value ? "join" : "create",
);
function submit(mode: "create" | "join" | "watch") {
  return mode === "create"
    ? create(name.value)
    : mode === "watch"
      ? watchRoom(joinCode.value)
      : join(joinCode.value, name.value);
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
const reelStart = ref<string | undefined>();
const spinReels = ref(true);
const reelDelay = ref(0);
function selectTab(next: "create" | "join" | "watch") {
  if (next === tab.value) return;
  reelStart.value =
    tab.value === "create" ? "COLOR!" : joinCode.value.padEnd(6, "?");
  spinReels.value = (tab.value === "create") !== (next === "create");
  reelDelay.value = spinReels.value ? 700 : 0;
  tab.value = next;
}
</script>
<template>
  <div class="game-menu">
    <h1 class="menu-title">
      <span class="title-the">The</span> <span class="title-color">Color</span>{{ " " }}
      <span class="title-game">Game</span> <small>ByAidan</small>
    </h1>
    <div class="menu-layout">
      <section class="menu-card">
        <div class="menu-tabs" role="tablist" aria-label="Room action">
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
        </div>
        <div
          id="room-form"
          class="menu-card-body"
          role="tabpanel"
          :aria-labelledby="`${tab}-tab`"
        >
          <Transition name="menu-slide" @before-leave="deactivate"
            ><MenuActionForm
              :key="tab"
              :mode="tab"
              :reel-start="reelStart"
              :spin-reels="spinReels"
              :reel-delay="reelDelay"
              v-model:name="name"
              v-model:code="joinCode"
              :busy="busy"
              @submit="submit(tab)"
          /></Transition>
        </div>
      </section>
      <GameRules />
    </div>
  </div>
</template>

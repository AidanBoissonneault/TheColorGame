<script setup lang="ts">
import { ref, computed, watch } from "vue";
import AmbientBackground from "../../../packages/ui/src/components/ui/AmbientBackground.vue";
import GamesHeader from "../../../packages/ui/src/components/ui/GamesHeader.vue";
import { usePresence } from "../../../packages/ui/src/composables/usePresence";
import { useRoom } from "./composables/useRoom";
import { useSounds } from "./composables/useSounds";
import LobbyView from "./views/LobbyView.vue";
import ReplayView from "./views/ReplayView.vue";
import ResultsView from "./views/ResultsView.vue";
import TableView from "./views/TableView.vue";
import { defaults } from "./game/engine";

const config = ref({ ...defaults });
const player = ref<{
  name: string;
  username: string;
  icon?: string | null;
} | null>(null);
const {
  room,
  session,
  me,
  host,
  lobby,
  now,
  busy,
  error,
  status,
  initialCode,
  resumeCode,
  enter,
  replayPage,
  playAgain,
  leave,
  startPractice,
  start,
  send,
  ready,
} = useRoom();
const watching = ref(false);
const replaying = ref(false);
const results = ref(false);
const finished = computed(() => room.value?.phase === "finished");
const eliminated = computed(() => !!room.value?.players[me.value]?.eliminated);
const practiceMode = computed(() => room.value?.id === "local");
watch([finished, eliminated], ([done, out], _, cleanup) => {
  watching.value = false;
  replaying.value = false;
  results.value = false;
  if (!done && !out) return;
  const timer = window.setTimeout(() => (results.value = true), 2600);
  cleanup(() => clearTimeout(timer));
});
watch(lobby, (open) => {
  if (open && room.value) config.value = { ...room.value.config };
});
const atTable = computed(
  () =>
    room.value &&
    !lobby.value &&
    (!results.value || watching.value || replaying.value),
);
const { muted, playClick } = useSounds(room);
usePresence(player, () =>
  session.value?.viewer ? "" : (room.value?.code ?? ""),
);
</script>
<template>
  <AmbientBackground />
  <div
    class="poker-shell page-shell"
    :class="{ playing: atTable }"
    @click="playClick"
  >
    <GamesHeader
      v-if="!atTable"
      game="poker"
      v-model="player"
      :lobby="lobby && !session?.viewer ? room?.code : undefined"
    />
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="status === 'Reconnecting'">Reconnecting...</p>
    <Transition name="screen" mode="out-in" appear>
      <LobbyView
        v-if="!room || lobby"
        :key="room?.id || 'menu'"
        :room="room"
        :host="host"
        :viewer="session?.viewer"
        :busy="busy"
        v-model:config="config"
        :initial-code="initialCode"
        :resume-code="resumeCode"
        :player="player"
        @enter="enter"
        @practice="startPractice"
        @start="start"
        @leave="send({ type: 'leave' })"
        @clear-error="error = ''"
      />
      <ReplayView
        v-else-if="replaying"
        :load="replayPage"
        :start="room.matchRevision ?? 0"
        @close="replaying = false"
      />
      <ResultsView
        v-else-if="results && !watching"
        :table="room"
        :me="me"
        :practice="practiceMode"
        :busy="busy"
        @replay="replaying = true"
        @play-again="playAgain"
        @leave="leave"
        @watch="watching = true"
      />
      <TableView
        v-else
        :table="room"
        :me="me"
        :now="now"
        :busy="busy"
        @send="send"
        @ready="ready"
      />
    </Transition>
    <footer>
      <a href="/">Games</a
      ><button @click.stop="muted = !muted">
        Sound {{ muted ? "off" : "on" }}</button
      ><button v-if="watching" @click="watching = false">Results</button
      ><a
        v-else-if="room && !lobby && !results && !finished && !eliminated"
        href="/poker"
        >Exit table</a
      >
    </footer>
  </div>
</template>
<style scoped>
.poker-shell {
  position: relative;
  z-index: 1;
  width: min(1100px, 94%);
  margin: auto;
  gap: 14px;
}
.poker-shell.playing {
  height: 100dvh;
  gap: 0;
}
.playing > footer {
  flex: none;
  padding: 10px 0;
  gap: clamp(10px, 5vw, 24px);
  font-size: clamp(12px, 3.5vw, 16px);
  white-space: nowrap;
}
@media (max-height: 500px) {
  .playing > footer {
    padding: 3px 0;
    font-size: 12px;
  }
}
footer {
  display: flex;
  align-items: center;
}
footer {
  justify-content: center;
  padding: 18px;
  gap: 24px;
}
footer button {
  border: none;
  background: none;
  color: inherit;
}
footer > *:hover {
  color: #57e4b1;
}
[role="alert"] {
  color: #ff9383;
  text-align: center;
}
.screen-enter-active,
.screen-leave-active {
  transition:
    opacity 0.18s,
    transform 0.18s;
}
.screen-enter-from,
.screen-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
@media (prefers-reduced-motion: reduce) {
  .screen-enter-active,
  .screen-leave-active {
    transition: none;
  }
}
</style>

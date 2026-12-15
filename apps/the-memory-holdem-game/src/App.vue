<script setup lang="ts">
import { ref } from "vue";
import AmbientBackground from "../../../packages/ui/src/components/ui/AmbientBackground.vue";
import GamesHeader from "../../../packages/ui/src/components/ui/GamesHeader.vue";
import { usePresence } from "../../../packages/ui/src/composables/usePresence";
import { useRoom } from "./composables/useRoom";
import { useSounds } from "./composables/useSounds";
import LobbyView from "./views/LobbyView.vue";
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
  startPractice,
  start,
  send,
  ready,
} = useRoom();
const { muted, playClick } = useSounds(room);
usePresence(player, () =>
  session.value?.viewer ? "" : (room.value?.code ?? ""),
);
</script>
<template>
  <AmbientBackground />
  <div class="poker-shell page-shell" @click="playClick">
    <GamesHeader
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
      ><a v-if="room && !lobby" href="/poker">Exit table</a>
    </footer>
  </div>
</template>
<style scoped>
.poker-shell {
  width: min(1100px, 94%);
  margin: auto;
  gap: 14px;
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

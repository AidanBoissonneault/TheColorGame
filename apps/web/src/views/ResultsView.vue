<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoom } from "../composables/useRoom";
import ArcadePanel from "../components/ui/ArcadePanel.vue";
import GameBoard from "../components/board/GameBoard.vue";
import ReplayViewer from "../components/game/ReplayViewer.vue";
const { room, session, leave, command, busy } = useRoom();
const winner = computed(() =>
  room.value?.players.find((player) => player.id === room.value?.winnerId),
);
async function leaveRoom() {
  if (await command({ type: "leave_room" })) leave();
}
const showReplay = ref(false);
</script>
<template>
  <div v-if="room" class="room-phase-screen results-screen">
    <div class="two-column">
      <ArcadePanel title="Winner"
        ><p data-testid="winner" class="winner-name">{{ winner?.name }}<span class="handle" v-if="winner?.username">@{{ winner.username }}</span></p>
        <div class="actions">
          <button
            class="button primary"
            data-testid="play-again"
            :disabled="busy"
            @click="command({ type: 'play_again' })"
          >
            Play again</button
          ><button
            class="button secondary"
            data-testid="new-game"
            :disabled="busy"
            @click="leaveRoom"
          >
            Leave
          </button>
        </div></ArcadePanel
      >
      <ArcadePanel v-if="room.arena" title="The final board"
        ><GameBoard
          :arena="room.arena"
          :pieces="
            room.submittedProof
              ? [
                  ...room.submittedProof.pieces,
                  ...room.submittedProof.proof.partners,
                ]
              : room.pieces
          "
          :paths="room.submittedProof?.proof.paths ?? []"
      /></ArcadePanel>
    </div>
    <ArcadePanel v-if="room.id !== 'solo'" title="Replay"
      ><button
        class="button secondary"
        data-testid="open-replay"
        @click="showReplay = !showReplay"
      >
        {{ showReplay ? "Hide replay" : "Watch replay" }}</button
      ><ReplayViewer v-if="showReplay && session" :session="session"
    /></ArcadePanel>
  </div>
</template>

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
  <div v-if="room" class="results-screen">
    <div v-if="!showReplay" class="victory" role="status">
      <i v-for="n in 18" :key="n" aria-hidden="true" :style="{'--n':n}"></i>
      <strong>Winner</strong>
        <p data-testid="winner" class="winner-name">{{ winner?.name }}<span class="handle" v-if="winner?.username">@{{ winner.username }}</span></p>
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
        </div>

    </div>
    <ArcadePanel v-if="room.arena && !showReplay" class="game-board-panel">
      <GameBoard :arena="room.arena" :pieces="room.submittedProof ? [...room.submittedProof.pieces, ...room.submittedProof.proof.partners] : room.pieces" :paths="room.submittedProof?.proof.paths ?? []" />
    </ArcadePanel>
    <ArcadePanel class="replay" v-if="room.id !== 'solo'"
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

<style scoped>
.results-screen { position:relative; flex:1; min-height:0; display:flex; flex-direction:column }
.results-screen > .game-board-panel {background:transparent; padding:0; border:0; box-shadow:none}
.victory { position:absolute; z-index:8; top:52%; left:50%; translate:-50% -50%; width:min(282px,86%); text-align:center; background:#191919eb; border:0; border-radius:14px; box-shadow:0 8px 28px #0006; padding:12px; }
.victory .actions { justify-content:center; flex-wrap:nowrap; gap:8px }
.victory .button {flex:1; padding:6px 4px; min-height:44px}
.victory strong {color:#ffd360}
.victory .winner-name {font-size:1.8rem; line-height:1.1; margin:6px 0 12px}
.results-screen .replay {padding:6px 8px 12px}

.replay { z-index:9; max-height:70dvh; overflow:auto; text-align:center }
.victory i { position:absolute; top:50%; left:50%; width:8px; height:12px; background:#ffd360; pointer-events:none; opacity:0 }
.victory i:nth-child(3n) { background:#62edba }
.victory i:nth-child(3n+1) { background:#ff93d6 }
@media (prefers-reduced-motion:no-preference) {
  .victory { animation:cheer .32s ease-out }
  .victory i { animation:burst 1.25s calc(var(--n)*18ms) ease-out }
}
@keyframes cheer { from {scale:.8} 70% {scale:1.05} }
@keyframes burst {
  0%,65% { opacity:1 }
  to { transform:rotate(calc(var(--n)*137deg)) translateY(min(42vw,270px)) rotate(240deg) }
}
</style>

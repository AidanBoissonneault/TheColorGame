<script setup lang="ts">
import { computed } from "vue";
import { useRoom } from "../composables/useRoom";
import { useCountdown } from "../composables/useCountdown";
import PlayerList from "../components/lobby/PlayerList.vue";
import GameBoard from "../components/board/GameBoard.vue";
import RoomCode from "../components/ui/RoomCode.vue";
const { room, preview, leave, connection } = useRoom();
const countdown = useCountdown(computed(() => room.value?.deadline));
const actorId = computed(() =>
  room.value?.phase === "proof"
    ? room.value.challenge?.defenderId
    : room.value?.currentPlayerId,
);
const actor = computed(() =>
  room.value?.players.find((player) => player.id === actorId.value),
);
const chooser = computed(() =>
  room.value?.players.find((player) => player.id === room.value?.chooserId),
);
const winner = computed(() =>
  room.value?.players.find((player) => player.id === room.value?.winnerId),
);
const orderedPlayers = computed(() =>
  [...(room.value?.players ?? [])].sort((a, b) => {
    if (!room.value?.order.length) return a.seat - b.seat;
    if (a.eliminated !== b.eliminated)
      return Number(a.eliminated) - Number(b.eliminated);
    return room.value.order.indexOf(a.id) - room.value.order.indexOf(b.id);
  }),
);
const proof = computed(() =>
  room.value?.phase === "proof"
    ? (preview.value?.proof ?? room.value.proof)
    : !preview.value?.pieces?.length
      ? room.value?.submittedProof?.proof
      : null,
);
const pieces = computed(() => [
  ...(room.value?.pieces ?? []),
  ...(room.value?.phase === "playing" ? (preview.value?.pieces ?? []) : []),
  ...(proof.value?.partners ?? []),
]);
const headline = computed(() => {
  switch (room.value?.phase) {
    case "lobby":
      return "Join the room to play";
    case "arena_submission":
      return "Players are shaping the arena";
    case "order_choice":
      return `${chooser.value?.name ?? "A player"} chooses who starts`;
    case "proof":
      return `${actor.value?.name ?? "A player"} is proving the paths`;
    case "recovery":
      return `${actor.value?.name ?? "A player"} is making space`;
    case "finished":
      return `${winner.value?.name ?? "Nobody"} wins!`;
    default:
      return `${actor.value?.name ?? "A player"}'s turn`;
  }
});
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    /* Shared screen remains usable when fullscreen is unavailable. */
  }
}
</script>
<template>
  <div
    v-if="room"
    class="room-phase-screen viewer-screen"
    data-testid="viewer-screen"
  >
    <header class="viewer-heading">
      <div>
        <p class="muted small">
          Shared screen
          <span
            class="connection"
            :class="{ live: connection === 'Live' }"
            role="status"
            >{{ connection }}</span
          >
        </p>
        <h1 aria-live="polite">{{ headline }}</h1>
      </div>
      <div class="actions">
        <div v-if="room.deadline" class="timer" aria-label="Time remaining">
          {{ countdown }}
        </div>
        <button class="button quiet" @click="fullscreen">Fullscreen</button
        ><button class="button quiet" data-testid="leave-viewer" @click="leave">
          Leave screen
        </button>
      </div>
    </header>
    <div class="viewer-layout">
      <div v-if="room.arena" class="viewer-board">
        <GameBoard
          :arena="room.arena"
          :pieces="pieces"
          :paths="proof?.paths ?? []"
          :max-cell-size="112"
        />
      </div>
      <div v-else class="viewer-waiting">
        <RoomCode :code="room.code" />
        <p class="muted">
          Open this game on your phone and join with the code.
        </p>
        <p v-if="room.phase === 'lobby'" class="muted small">
          Waiting for the host to start.
        </p>
        <ul v-else class="submission-list">
          <li
            v-for="player in room.players.filter(
              (player) => !player.eliminated,
            )"
            :key="player.id"
          >
            <span>{{ player.name }}<span class="handle" v-if="player.username">@{{ player.username }}</span></span
            ><span class="badge">{{
              Object.hasOwn(room.submissions, player.id)
                ? room.submissions[player.id]
                  ? "Submitted"
                  : "Skipped"
                : "Building..."
            }}</span>
          </li>
        </ul>
      </div>
      <aside class="viewer-roster">
        <p class="muted small">
          ROOM <b>{{ room.code }}</b> ·
          {{
            room.players.filter((player) => !player.eliminated).length
          }}
          players
        </p>
        <PlayerList
          :players="orderedPlayers"
          :host-id="room.hostId"
          :current-player-id="actorId"
        />
        <p class="muted small">
          {{
            room.phase === "proof"
              ? "Proof paths appear as they are drawn."
              : "Moves appear live, before they are confirmed."
          }}
        </p>
      </aside>
    </div>
  </div>
</template>

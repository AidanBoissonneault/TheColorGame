<script setup lang="ts">
import { MAX_PLAYERS } from "../room";
import { computed, onMounted, ref } from "vue";
import { useRoom } from "../composables/useRoom";
import { useCountdown } from "@byaidan/sdk/timer/vue";
import PlayerList from "../components/lobby/PlayerList.vue";
import GameBoard from "../components/board/GameBoard.vue";
import RoomCode from "../../../../packages/ui/src/components/ui/RoomCode.vue";
const { room, preview, leave, connection, join, busy, viewerName } = useRoom();
const account = ref<string>();
const available = computed(() => room.value?.phase === "lobby" &&
  room.value.players.filter(player => !player.eliminated).length < MAX_PLAYERS);
onMounted(async () => {
  try {
    const response = await fetch("/api/profile");
    if (response.ok) account.value = (await response.json()).player?.name;
  } catch {
    // Guests can still enter a name.
  }
});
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
      return available.value ? "Join the room to play" : "Lobby full";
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
        <form v-if="available" class="stack" @submit.prevent="join(room.code, account || viewerName)">
          <label v-if="!account">Player name<input required maxlength="24" v-model="viewerName" /></label>
          <button class="button primary" :disabled="busy" data-testid="viewer-join">
            {{ account ? "Join as " + account : "Join room" }}
          </button>
        </form>
        <p v-else class="small muted">Watching only. You can join when a lobby seat opens.</p>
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

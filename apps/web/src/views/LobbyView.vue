<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoom } from "../composables/useRoom";
import { useCompactLayout } from "../composables/useCompactLayout";
import LobbyPlayerList from "../components/lobby/LobbyPlayerList.vue";
import GameRules from "../components/ui/GameRules.vue";
import RoomCode from "../components/ui/RoomCode.vue";
const { room, session, me, isHost, command, busy } = useRoom();
const compact = useCompactLayout();
const copied = ref(false);
const minSize = ref(room.value?.boardSizeRange?.min ?? 4);
const maxSize = ref(room.value?.boardSizeRange?.max ?? 16);
watch(() => room.value?.boardSizeRange, (range) => {
  minSize.value = range?.min ?? 4;
  maxSize.value = range?.max ?? 16;
}, { deep: true });
const validRange = computed(() => Number.isInteger(minSize.value) && Number.isInteger(maxSize.value) && minSize.value >= 4 && maxSize.value <= 64 && minSize.value <= maxSize.value);

const turnSeconds = ref(room.value?.timers?.turnSeconds ?? 180);
const proofSeconds = ref(room.value?.timers?.proofSeconds ?? 300);
watch(() => room.value?.timers, (timers) => {
  turnSeconds.value = timers?.turnSeconds ?? 180;
  proofSeconds.value = timers?.proofSeconds ?? 300;
}, { deep: true });
const validTimers = computed(() => [turnSeconds.value, proofSeconds.value].every(value => Number.isInteger(value) && value >= 10 && value <= 3600));

const activePlayers = computed(
  () => room.value?.players.filter((player) => !player.eliminated) ?? [],
);
const canStart = computed(() => activePlayers.value.length >= 2);
async function copyInvite() {
  try {
    await navigator.clipboard.writeText(
      `${location.origin}/?room=${room.value?.code}`,
    );
    copied.value = true;
  } catch {
    copied.value = false;
  }
}
</script>
<template>
  <div v-if="room" class="game-menu lobby-screen">
    <h1 class="menu-title">
      <span class="title-the">The</span> <span class="title-color">Color</span>{{ " " }}
      <span class="title-game">Game</span> <small>ByAidan</small>
    </h1>
    <div class="menu-layout">
      <section class="menu-card">
        <div class="menu-card-body">
          <RoomCode :code="room.code" />
          <button class="button quiet copy-invite" @click="copyInvite">
            {{ copied ? "✓ Invite copied" : "Copy invite link" }}
          </button>

          <div class="lobby-board-settings">
            <h2>Board size</h2>
            <p class="small muted">Allowed dimensions: {{ room.boardSizeRange?.min ?? 4 }} to {{ room.boardSizeRange?.max ?? 16 }} tiles per side.</p>
            <template v-if="isHost">
              <label>Minimum <input v-model.number="minSize" type="number" min="4" max="64" data-testid="board-size-min" /></label>
              <label>Maximum <input v-model.number="maxSize" type="number" min="4" max="64" data-testid="board-size-max" /></label>
              <button class="button secondary" data-testid="save-board-size" :disabled="busy || !validRange || (minSize === (room.boardSizeRange?.min ?? 4) && maxSize === (room.boardSizeRange?.max ?? 16))" @click="command({ type: 'set_board_size_range', min: minSize, max: maxSize })">Set size range</button>
              <p class="small muted">Changing the range resets readiness.</p>
            </template>
          </div>
          <div class="lobby-board-settings" data-testid="room-timer-settings">
            <h2>Time limits</h2>
            <p class="small muted">Turn: {{ room.timers?.turnSeconds ?? 180 }} seconds. Proof: {{ room.timers?.proofSeconds ?? 300 }} seconds.</p>
            <p class="small muted">Running out of time eliminates the active player.</p>
            <template v-if="isHost && !me?.eliminated">
              <label>Turn (seconds) <input v-model.number="turnSeconds" type="number" min="10" max="3600" data-testid="turn-seconds" /></label>
              <label>Proof (seconds) <input v-model.number="proofSeconds" type="number" min="10" max="3600" data-testid="proof-seconds" /></label>
              <button class="button secondary" data-testid="save-timers" :disabled="busy || !validTimers || (turnSeconds === (room.timers?.turnSeconds ?? 180) && proofSeconds === (room.timers?.proofSeconds ?? 300))" @click="command({ type: 'set_timers', turnSeconds, proofSeconds })">Set time limits</button>
              <p class="small muted">Choose 10 to 3,600 seconds. Changing the limits resets readiness.</p>
            </template>
          </div>
          <div class="actions">
            <button
              v-if="!me?.eliminated"
              class="button"
              :class="me?.ready ? 'secondary' : 'primary'"
              data-testid="ready-toggle"
              :disabled="busy"
              @click="command({ type: 'ready', ready: !me?.ready })"
            >
              {{ me?.ready ? "✓ Ready" : "Ready to play" }}</button
            ><button
              v-if="isHost && !me?.eliminated"
              class="button primary"
              data-testid="start-game"
              :disabled="busy || !canStart"
              @click="command({ type: 'start' })"
            >
              {{ canStart ? "Start game" : "Need 2 players" }}
            </button>
          </div>
          <div
            v-if="compact"
            class="lobby-roster-heading mobile-roster-heading"
          >
            <h2>Players</h2>
            <span class="muted small">{{ activePlayers.length }}/8</span>
          </div>
          <LobbyPlayerList
            v-if="compact"
            :players="room.players"
            :host-id="room.hostId"
            :my-id="session?.playerId"
          />
          <p
            v-if="canStart || me?.eliminated"
            class="muted small"
            role="status"
          >
            {{
              me?.eliminated
                ? "You withdrew. Stay to watch while a replacement joins."
                : isHost
                  ? "Start whenever you like. Ready checks are optional."
                  : "Get comfortable. The host will start the game."
            }}
          </p>
        </div>
      </section>
      <aside v-if="!compact" class="lobby-side">
        <section class="lobby-roster" aria-label="Players">
          <header class="lobby-roster-heading">
            <h2>Players</h2>
            <span class="muted small">{{ activePlayers.length }}/8</span>
          </header>
          <LobbyPlayerList
            :players="room.players"
            :host-id="room.hostId"
            :my-id="session?.playerId"
          />
        </section>
      </aside>
      <GameRules />
    </div>
  </div>
</template>

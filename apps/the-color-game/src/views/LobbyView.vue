<script setup lang="ts">
import TilePicker from "../components/ui/TilePicker.vue";
import ClockPicker from "../components/ui/ClockPicker.vue";
import { clockId } from "@byaidan/sdk/timer";
import { computed, ref, watch } from "vue";
import { useRoom } from "../composables/useRoom";
import { useCompactLayout } from "../composables/useCompactLayout";
import LobbyPlayerList from "../components/lobby/LobbyPlayerList.vue";
import GameRules from "../components/ui/GameRules.vue";
import RoomCode from "../../../../packages/ui/src/components/ui/RoomCode.vue";
const { room, session, me, isHost, command, busy } = useRoom();
const tab = ref("Size");
const compact = useCompactLayout();
const copied = ref(false);
const minSize = ref(room.value?.boardSizeRange?.min ?? 4);
const maxSize = ref(room.value?.boardSizeRange?.max ?? 16);
// A readiness broadcast replaces the snapshot, but must preserve unsaved edits.
watch(
  [() => room.value?.boardSizeRange?.min, () => room.value?.boardSizeRange?.max],
  ([min, max]) => {
    minSize.value = min ?? 4;
    maxSize.value = max ?? 16;
  },
);
function normalize(value: number | string, fallback: number) {
  return String(value).trim() && Number.isFinite(Number(value)) ? Math.min(64, Math.max(4, Math.round(Number(value)))) : fallback;
}
const validRange = computed(() => normalize(minSize.value,4) <= normalize(maxSize.value,64));

const activePlayers = computed(
  () => room.value?.players.filter((player) => !player.eliminated) ?? [],
);
const canStart = computed(() => activePlayers.value.length >= 2);
async function copyInvite() {
  try {
    await navigator.clipboard.writeText(
      `${location.origin}/r/${room.value?.code}`,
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
      <span class="title-game">Game<span class="game-period">.</span></span>
    </h1>
    <div class="menu-layout">
      <section class="menu-card">
        <div class="menu-card-body">
          <RoomCode :code="room.code" />
          <button class="button quiet copy-invite" @click="copyInvite">
            {{ copied ? "✓ Invite copied" : "Copy invite link" }}
          </button>

          <nav aria-label="Game settings" class="settings-tabs">
            <button v-for="item in ['Size','Tiles','Clock']" :key="item" class="button" :class="item === tab ? 'primary' : 'secondary'" :aria-pressed="item === tab" @click="tab = item">{{ item }}</button>
          </nav>
          <div v-show="tab === 'Tiles'" class="lobby-board-settings">
            <h2>Tile shape</h2>
            <TilePicker :selected="room.tile ?? 'square'" :disabled="busy || !isHost" @choose="command({type:'set_tile', tile:$event})" />
            <p class="small muted">Connect across shared edges. Changing tiles resets readiness.</p>
          </div>
          <div v-show="tab === 'Size'" class="lobby-board-settings">
            <h2>Board size</h2>
            <p class="small muted">Allowed dimensions: {{ room.boardSizeRange?.min ?? 4 }} to {{ room.boardSizeRange?.max ?? 16 }} tiles per side.</p>
            <template v-if="isHost">
              <label>Minimum <input v-model="minSize" @blur="minSize = normalize(minSize, 4)" type="text" inputmode="numeric" data-testid="board-size-min" /></label>
              <label>Maximum <input v-model="maxSize" @blur="maxSize = normalize(maxSize, 64)" type="text" inputmode="numeric" data-testid="board-size-max" /></label>
              <button class="button secondary" data-testid="save-board-size" :disabled="busy || !validRange || (minSize === (room.boardSizeRange?.min ?? 4) && maxSize === (room.boardSizeRange?.max ?? 16))" @click="command({ type: 'set_board_size_range', min: normalize(minSize,4), max: normalize(maxSize,64) })">Set size range</button>
              <p class="small muted">{{ validRange ? 'Sizes round to 4–64. Changes reset readiness.' : 'Minimum must be at most maximum.' }}</p>
            </template>
          </div>
          <div v-show="tab === 'Clock'" class="lobby-board-settings" data-testid="room-timer-settings">
            <h2>Time limits</h2>
            <ClockPicker :selected="clockId(room.timers)" :busy="busy" :readonly="!isHost" @choose="command({ type: 'set_timers', preset: $event })" />
            <p v-if="isHost" class="small muted">Changing the clock resets readiness.</p>
            <p class="small muted">Running out of time eliminates the active player.</p>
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

<style scoped>
.settings-tabs {display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:16px}
.settings-tabs button {padding-inline:4px}
</style>

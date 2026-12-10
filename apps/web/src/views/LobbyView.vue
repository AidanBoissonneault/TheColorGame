<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoom } from "../composables/useRoom";
import { useCompactLayout } from "../composables/useCompactLayout";
import LobbyPlayerList from "../components/lobby/LobbyPlayerList.vue";
import GameRules from "../components/ui/GameRules.vue";
import RoomCode from "../components/ui/RoomCode.vue";
const { room, session, me, isHost, command, busy } = useRoom();
const compact = useCompactLayout();
const copied = ref(false);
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
      <span class="title-the">The</span> <span class="title-color">Color</span>
      <span class="title-game">Game</span> <small>ByAidan</small>
    </h1>
    <div class="menu-layout">
      <section class="menu-card">
        <div class="menu-card-body">
          <RoomCode :code="room.code" />
          <button class="button quiet copy-invite" @click="copyInvite">
            {{ copied ? "✓ Invite copied" : "Copy invite link" }}
          </button>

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

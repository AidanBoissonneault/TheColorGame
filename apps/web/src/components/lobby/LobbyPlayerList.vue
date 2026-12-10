<script setup lang="ts">
import type { Player } from "@color-link/shared";
import { useRoom } from "../../composables/useRoom";
import PlayerList from "./PlayerList.vue";
import LobbyLeaveAction from "./LobbyLeaveAction.vue";
defineProps<{ players: Player[]; hostId: string; myId?: string }>();
const { command, busy } = useRoom();
</script>
<template>
  <PlayerList :players="players" :host-id="hostId" :my-id="myId">
    <template #actions="{ player }"
      ><LobbyLeaveAction v-if="player.id === myId"
    /></template>
    <template #status="{ player }">
      <button
        v-if="player.id === myId && !player.eliminated"
        class="button lobby-ready-button"
        data-testid="player-ready-toggle"
        :aria-pressed="player.ready"
        :aria-label="
          player.ready ? 'Mark yourself not ready' : 'Mark yourself ready'
        "
        :disabled="busy"
        @click="command({ type: 'ready', ready: !player.ready })"
      >
        {{ player.ready ? "Ready" : "Joined" }}
      </button>
      <span
        v-else
        class="badge"
        :class="{ success: player.ready && !player.eliminated }"
        >{{
          player.eliminated ? "Out" : player.ready ? "Ready" : "Joined"
        }}</span
      >
    </template>
  </PlayerList>
</template>

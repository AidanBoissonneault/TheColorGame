<script setup lang="ts">
import type { Player } from "../../room";
import PlayerToken from "../../../../../packages/ui/src/components/lobby/PlayerToken.vue";
defineProps<{
  players: Player[];
  hostId: string;
  myId?: string;
  currentPlayerId?: string | null;
}>();
</script>
<template>
  <ul class="player-list">
    <li
      v-for="player in players"
      :key="player.id"
      :class="{
        'is-current': currentPlayerId === player.id,
        eliminated: player.eliminated,
      }"
    >
      <PlayerToken :icon="player.icon" :seat="player.seat" />
      <span class="player-name"
        >{{ player.name }} <small v-if="player.id === myId">you</small
        ><small v-if="player.id === hostId">host</small
        ><span class="handle" v-if="player.username"
          >@{{ player.username }}</span
        ></span
      >
      <slot name="actions" :player="player" />
      <slot name="status" :player="player"
        ><span
          class="badge"
          :class="{ success: player.ready && !player.eliminated }"
          >{{
            player.eliminated
              ? "Out"
              : currentPlayerId === player.id
                ? "Playing"
                : player.ready
                  ? "Ready"
                  : "Joined"
          }}</span
        ></slot
      >
    </li>
  </ul>
</template>

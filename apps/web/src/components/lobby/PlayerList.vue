<script setup lang="ts">
import type { Player } from '@color-link/shared';
defineProps<{ players: Player[]; hostId: string; myId?: string; currentPlayerId?: string | null }>();
</script>
<template>
  <ul class="player-list">
    <li v-for="player in players" :key="player.id" :class="{ 'is-current': currentPlayerId === player.id, eliminated: player.eliminated }">
      <span class="player-avatar">{{ player.name.slice(0, 1).toUpperCase() }}</span>
      <span class="player-name">{{ player.name }} <small v-if="player.id === myId">you</small><small v-if="player.id === hostId">host</small></span>
      <span class="badge" :class="{ success: player.ready && !player.eliminated }">{{ player.eliminated ? 'Out' : currentPlayerId === player.id ? 'Playing' : player.ready ? 'Ready' : 'Joined' }}</span>
    </li>
  </ul>
</template>

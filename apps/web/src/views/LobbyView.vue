<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoom } from '../composables/useRoom';
import ArcadePanel from '../components/ui/ArcadePanel.vue';
import PlayerList from '../components/lobby/PlayerList.vue';
const { room, session, me, isHost, command, busy } = useRoom();
const copied = ref(false);
const canStart = computed(() => !!room.value && room.value.players.length >= 2 && room.value.players.every(player => player.ready));
async function copyInvite() {
  try { await navigator.clipboard.writeText(`${location.origin}/?room=${room.value?.code}`); copied.value = true; } catch { copied.value = false; }
}
</script>
<template>
  <div v-if="room" class="two-column">
    <ArcadePanel title="Your room is open" eyebrow="THE LOBBY">
      <p class="muted">Open this site on another device and enter this code.</p>
      <p class="room-code" data-testid="room-code">{{ room.code }}</p>
      <button class="button secondary" @click="copyInvite">{{ copied ? 'Invite copied' : 'Copy invite link' }}</button>
      <div class="notice">Everyone marks ready. The host starts the game, then each player can build an arena or skip.</div>
    </ArcadePanel>
    <ArcadePanel :title="`Players · ${room.players.length}/8`" eyebrow="ASSEMBLE YOUR RIVALS">
      <PlayerList :players="room.players" :host-id="room.hostId" :my-id="session?.playerId" />
      <div class="actions">
        <button class="button" :class="me?.ready ? 'secondary' : 'primary'" data-testid="ready-toggle" :disabled="busy" @click="command({ type: 'ready', ready: !me?.ready })">{{ me?.ready ? 'Not ready' : 'Ready to play' }}</button>
        <button v-if="isHost" class="button primary" data-testid="start-game" :disabled="busy || !canStart" @click="command({ type: 'start' })">Start game</button>
      </div>
      <p v-if="!canStart" class="muted small">At least two players are needed. Everyone must be ready.</p>
    </ArcadePanel>
  </div>
</template>

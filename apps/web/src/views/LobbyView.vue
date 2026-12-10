<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoom } from '../composables/useRoom';
import ArcadePanel from '../components/ui/ArcadePanel.vue';
import PlayerList from '../components/lobby/PlayerList.vue';
import { useCompactLayout } from '../composables/useCompactLayout';
const { room, session, me, isHost, command, busy } = useRoom();
const compact = useCompactLayout();
const copied = ref(false);
const activePlayers = computed(() => room.value?.players.filter(player => !player.eliminated) ?? []);
const canStart = computed(() => activePlayers.value.length >= 2 && activePlayers.value.every(player => player.ready));
async function copyInvite() {
  try { await navigator.clipboard.writeText(`${location.origin}/?room=${room.value?.code}`); copied.value = true; } catch { copied.value = false; }
}
</script>
<template>
  <div v-if="room" class="room-phase-screen lobby-screen two-column">
    <ArcadePanel title="Room code">
      <p class="room-code" data-testid="room-code">{{ room.code }}</p>
      <button class="button secondary" @click="copyInvite">{{ copied ? 'Invite copied' : 'Copy invite link' }}</button>
      <p class="muted small">Join on another device with this code.</p>
    </ArcadePanel>
    <ArcadePanel :title="`Players · ${activePlayers.length}/8 active`">
      <PlayerList v-if="!compact" :players="room.players" :host-id="room.hostId" :my-id="session?.playerId" />
      <div class="actions">
        <button v-if="!me?.eliminated" class="button" :class="me?.ready ? 'secondary' : 'primary'" data-testid="ready-toggle" :disabled="busy" @click="command({ type: 'ready', ready: !me?.ready })">{{ me?.ready ? 'Not ready' : 'Ready to play' }}</button>
        <button v-if="isHost && !me?.eliminated" class="button primary" data-testid="start-game" :disabled="busy || !canStart" @click="command({ type: 'start' })">Start game</button>
      </div>
      <p v-if="me?.eliminated" class="muted small" role="status">You withdrew from this lobby. You can stay to watch while a replacement joins.</p>
      <p v-else-if="!canStart" class="muted small">At least two active players are needed. Everyone still in the room must be ready.</p>
    </ArcadePanel>
  </div>
</template>

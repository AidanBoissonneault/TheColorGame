<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoom } from '../../composables/useRoom';
import PlayerList from '../lobby/PlayerList.vue';
import { useCompactLayout } from '../../composables/useCompactLayout';

const { room, session, me, connection, command, busy } = useRoom();
const compact = useCompactLayout();
const confirming = ref(false);
const available = computed(() => !!room.value && room.value.phase !== 'finished' && !me.value?.eliminated);
const confirmation = computed(() => room.value?.phase === 'lobby' ? 'Withdraw from this room?' : 'Leave the competition?');
</script>

<template>
  <footer v-if="room" class="room-bottom-dock" :class="{ 'forfeit-confirming': confirming }" data-testid="room-bottom-dock">
    <div class="dock-meta" aria-label="Room status">
      <span>ROOM <b>{{ room.code }}</b></span>
      <span>{{ room.players.filter(player => !player.eliminated).length }} / 8 active</span>
      <span class="connection" :class="{ live: connection === 'Live' }" role="status">{{ connection }}</span>
    </div>
    <PlayerList v-if="compact" class="dock-player-list" :players="room.players" :host-id="room.hostId" :my-id="session?.playerId" :current-player-id="room.phase === 'proof' ? room.challenge?.defenderId : room.currentPlayerId" />
    <div id="phase-action-dock" class="phase-action-dock" data-testid="phase-action-dock"></div>
    <div v-if="available" class="forfeit-control" :class="{ confirming }">
      <button v-if="!confirming" class="button quiet" data-testid="forfeit" @click="confirming = true">Forfeit</button>
      <template v-else>
        <span class="small">{{ confirmation }}</span>
        <button class="button danger" data-testid="confirm-forfeit" :disabled="busy" @click="command({ type: 'forfeit' })">Yes, forfeit</button>
        <button class="button quiet" data-testid="cancel-forfeit" @click="confirming = false">Cancel</button>
      </template>
    </div>
  </footer>
</template>

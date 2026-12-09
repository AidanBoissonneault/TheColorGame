<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoom } from '../composables/useRoom';
import { useCountdown } from '../composables/useCountdown';
import PlayerList from '../components/lobby/PlayerList.vue';
import PlacementPanel from '../components/game/PlacementPanel.vue';
import ProofPanel from '../components/game/ProofPanel.vue';
import RecoveryPanel from '../components/game/RecoveryPanel.vue';
const { room, session, me, command, busy } = useRoom();
const countdown = useCountdown(computed(() => room.value?.deadline));
const confirming = ref(false);
const currentName = computed(() => room.value?.players.find(player => player.id === room.value?.currentPlayerId)?.name);
</script>
<template>
  <div v-if="room" class="stack">
    <div class="view-heading"><div><p class="eyebrow">{{ room.phase === 'proof' ? 'PROOF CHALLENGE' : room.phase === 'recovery' ? 'RECOVERY TURN' : 'THE ARENA' }}</p><h1>{{ room.arena?.name }}</h1><p class="muted">{{ me?.eliminated ? 'You are spectating.' : room.phase === 'proof' ? 'All connections must be proven before time runs out.' : `${currentName}'s turn` }}</p></div><div class="timer" data-testid="countdown" aria-label="Time remaining">{{ countdown }}</div></div>
    <PlacementPanel v-if="room.phase === 'playing'" />
    <ProofPanel v-else-if="room.phase === 'proof'" />
    <RecoveryPanel v-else-if="room.phase === 'recovery'" />
    <div class="game-footer"><PlayerList :players="room.players" :host-id="room.hostId" :my-id="session?.playerId" :current-player-id="room.currentPlayerId" /><div v-if="!me?.eliminated" class="forfeit-control"><button v-if="!confirming" class="button quiet" data-testid="forfeit" @click="confirming = true">Forfeit</button><template v-else><span class="small">Leave the competition?</span><button class="button danger" data-testid="confirm-forfeit" :disabled="busy" @click="command({ type: 'forfeit' })">Yes, forfeit</button><button class="button quiet" @click="confirming = false">Cancel</button></template></div></div>
  </div>
</template>

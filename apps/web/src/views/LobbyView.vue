<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoom } from '../composables/useRoom';
import PlayerList from '../components/lobby/PlayerList.vue';
import GameRules from '../components/ui/GameRules.vue';
import RoomCode from '../components/ui/RoomCode.vue';
const { room, session, me, isHost, command, busy } = useRoom();
const copied = ref(false);
const activePlayers = computed(() => room.value?.players.filter(player => !player.eliminated) ?? []);
const canStart = computed(() => activePlayers.value.length >= 2);
async function copyInvite() {
  try { await navigator.clipboard.writeText(`${location.origin}/?room=${room.value?.code}`); copied.value = true; } catch { copied.value = false; }
}
</script>
<template>
<div v-if="room" class="game-menu lobby-screen">
<h1 class="menu-title">The <span>Color</span> Game <small>ByAidan</small></h1>
<div class="menu-layout"><section class="menu-card">
<div class="menu-tabs"><span class="lobby-tab">Your room</span><span class="muted small">{{ activePlayers.length }} / 8 players</span></div>
<div class="menu-card-body"><RoomCode :code="room.code" />
<button class="button quiet copy-invite" @click="copyInvite">{{ copied ? '✓ Invite copied' : 'Copy invite link' }}</button>
<PlayerList :players="room.players" :host-id="room.hostId" :my-id="session?.playerId" />
<div class="actions"><button v-if="!me?.eliminated" class="button" :class="me?.ready ? 'secondary' : 'primary'" data-testid="ready-toggle" :disabled="busy" @click="command({ type: 'ready', ready: !me?.ready })">{{ me?.ready ? '✓ Ready' : 'Ready to play' }}</button><button v-if="isHost && !me?.eliminated" class="button primary" data-testid="start-game" :disabled="busy || !canStart" @click="command({ type: 'start' })">Start game</button></div>
<p class="muted small" role="status">{{ me?.eliminated ? 'You withdrew. Stay to watch while a replacement joins.' : !canStart ? 'Invite at least one more player to begin.' : isHost ? 'Start whenever you like. Ready checks are optional.' : 'Get comfortable. The host will start the game.' }}</p>
</div></section><GameRules /></div></div>
</template>

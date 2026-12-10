<script setup lang="ts">
import { ref } from 'vue';
import { useRoom } from '../composables/useRoom';
import GameRules from '../components/ui/GameRules.vue';
import RoomCode from '../components/ui/RoomCode.vue';
const { create, join, watchRoom, busy } = useRoom();
const joinCode = ref(new URLSearchParams(location.search).get('room') ?? '');
const tab = ref(joinCode.value ? 'join' : 'create');
const name = ref('');
</script>
<template>
<div class="game-menu">
<h1 class="menu-title">The <span>Color</span> Game <small>ByAidan</small></h1>
<div class="menu-layout"><section class="menu-card">
<div class="menu-tabs" role="tablist" aria-label="Room action"><button id="create-tab" role="tab" :aria-selected="tab === 'create'" aria-controls="room-form" @click="tab = 'create'">Create room</button><button id="join-tab" data-testid="join-tab" role="tab" :aria-selected="tab === 'join'" aria-controls="room-form" @click="tab = 'join'">Join room</button><button id="watch-tab" data-testid="watch-tab" role="tab" :aria-selected="tab === 'watch'" aria-controls="room-form" @click="tab = 'watch'">Watch room</button></div>
<div id="room-form" class="menu-card-body" role="tabpanel" :aria-labelledby="`${tab}-tab`">
<RoomCode preview :code="tab !== 'create' && joinCode ? joinCode.toUpperCase().padEnd(6, '·') : 'COLOR!'" />
<p class="muted menu-caption">{{ tab === 'create' ? 'Create a room and invite your friends.' : tab === 'watch' ? 'A shared screen for the whole room. No player seat needed.' : 'Six characters. One shared board.' }}</p>
<form class="stack" @submit.prevent="tab === 'create' ? create(name) : tab === 'watch' ? watchRoom(joinCode) : join(joinCode, name)">
<label v-if="tab !== 'watch'">Your name<input v-model="name" :data-testid="tab === 'create' ? 'create-name' : 'join-name'" autocomplete="nickname" placeholder="What should we call you?" minlength="1" maxlength="24" required /></label>
<label v-if="tab !== 'create'">Room code<input v-model="joinCode" class="code-input" data-testid="join-code" placeholder="ABCDEF" autocomplete="off" maxlength="6" required /></label>
<button class="button primary" :data-testid="tab === 'create' ? 'create-room' : tab === 'watch' ? 'watch-room' : 'join-room'" :disabled="busy" type="submit">{{ busy ? 'One moment...' : tab === 'create' ? 'Create room' : tab === 'watch' ? 'Watch room' : 'Join room' }}</button>
</form></div></section><GameRules /></div></div>
</template>

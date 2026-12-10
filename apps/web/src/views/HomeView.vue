<script setup lang="ts">
import { ref } from 'vue';
import { useRoom } from '../composables/useRoom';
import ArcadePanel from '../components/ui/ArcadePanel.vue';
const { create, join, busy } = useRoom();
const createName = ref('');
const joinName = ref('');
const joinCode = ref(new URLSearchParams(location.search).get('room') ?? '');
</script>
<template>
  <div class="game-menu">
    <h1 class="menu-title">The <span>Color</span> Game <small>ByAidan</small></h1>
    <div class="menu-options">
      <ArcadePanel title="Create room">
        <form class="stack" @submit.prevent="create(createName)">
          <label>Your name<input v-model="createName" data-testid="create-name" autocomplete="nickname" placeholder="Player one" minlength="1" maxlength="24" required /></label>
          <button class="button primary" data-testid="create-room" :disabled="busy" type="submit">Create room</button>
        </form>
      </ArcadePanel>
      <ArcadePanel title="Join room">
        <form class="stack" @submit.prevent="join(joinCode, joinName)">
          <label>Your name<input v-model="joinName" data-testid="join-name" autocomplete="nickname" placeholder="Player two" maxlength="24" required /></label><label>Room code<input v-model="joinCode" class="code-input" data-testid="join-code" placeholder="ABCDEF" autocomplete="off" maxlength="6" required /></label>
          <button class="button secondary join-button" data-testid="join-room" :disabled="busy" type="submit">Join room</button>
        </form>
      </ArcadePanel>
    </div>
    <section class="menu-rules" aria-label="Game rules"><h2>Rules</h2><ul><li>2–8 players. Join the same room on your own devices.</li><li>Submit an arena or skip. The chosen player decides who starts.</li><li>The first turn places 1 node. Every later turn places 2 different colors.</li><li>Matching colors must connect through at least 6 cells without crossing or sharing cells.</li><li>Declare impossible to challenge the previous player. They have 5 minutes to prove every connection.</li><li>The loser is eliminated. The next player may remove up to 4 nodes. Last player remaining wins.</li></ul></section>
  </div>
</template>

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
  <div class="home-layout">
    <section class="hero">
      <p class="eyebrow">A GAME OF COLOR & CONVICTION</p>
      <h1>Make your move.<br /><span>Call the impossible.</span></h1>
      <p class="hero-copy">Build an arena, take turns placing colors, and leave your opponent with a puzzle they can't prove.</p>
      <div class="hero-pieces" aria-hidden="true"><span style="--piece-color: #ff657c">A</span><span style="--piece-color: #6ce5cd">B</span><span style="--piece-color: #b297ff">C</span></div>
      <ol class="quick-rules"><li><b>Build</b> your own checkerboard arena.</li><li><b>Place</b> one piece first, then two per turn.</li><li><b>Challenge</b> a board you think can't connect.</li></ol>
      <p class="muted">2–8 players · play across devices · no account needed</p>
    </section>
    <div class="stack">
      <ArcadePanel title="Open an arcade" eyebrow="HOST A GAME">
        <form class="stack" @submit.prevent="create(createName)">
          <label>Your name<input v-model="createName" data-testid="create-name" autocomplete="nickname" placeholder="Player one" minlength="1" maxlength="24" required /></label>
          <button class="button primary" data-testid="create-room" :disabled="busy" type="submit">Create room <span aria-hidden="true">↗</span></button>
        </form>
      </ArcadePanel>
      <ArcadePanel title="Got a room code?" eyebrow="JOIN YOUR FRIENDS">
        <form class="stack" @submit.prevent="join(joinCode, joinName)">
          <div class="form-row"><label>Your name<input v-model="joinName" data-testid="join-name" autocomplete="nickname" placeholder="Player two" maxlength="24" required /></label><label>Room code<input v-model="joinCode" class="code-input" data-testid="join-code" placeholder="ABCDEF" autocomplete="off" maxlength="6" required /></label></div>
          <button class="button secondary" data-testid="join-room" :disabled="busy" type="submit">Join room</button>
        </form>
      </ArcadePanel>
    </div>
  </div>
</template>

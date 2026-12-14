<script setup lang="ts">
import { games, type GameId } from "@byaidan/sdk/contracts";
import PlayerStats from "./PlayerStats.vue";

defineProps<{ username?: string; game?: GameId; lobby?: boolean }>();
</script>

<template>
  <div class="stats-page">
    <div class="heading">
      <h1>Stats<span>.</span></h1>
      <a v-if="game" href="#game">Back to {{ lobby ? "lobby" : games[game].title }}</a>
    </div>
    <PlayerStats v-if="username" :key="username" :username="username" :game="game" />
    <p v-else>Sign in to see your stats.</p>
  </div>
</template>

<style scoped>
.stats-page {
  width: min(960px, 100%);
  margin: clamp(28px, 7vh, 72px) auto 0;
  text-align: left;
}
.heading {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 30px;
}
h1 { font-size: clamp(2.6rem, 8vw, 5rem); line-height: 1; }
h1 span, a { color: var(--cyan); }
@media (prefers-reduced-motion: no-preference) {
  .app-shell .stats-page { animation: panel-arrive 180ms ease-out; }
}
</style>

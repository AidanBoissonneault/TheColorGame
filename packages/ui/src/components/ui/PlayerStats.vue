<script setup lang="ts">
import { games, type GameId } from "@byaidan/sdk/contracts";
import { computed, onMounted, ref } from "vue";
import { request as accountRequest } from "./accountRequest";

const props = defineProps<{ game?: GameId; username: string; compact?: boolean }>();
type Result = { game: GameId; played: number; wins: number };
const results = ref<Result[]>();
const summaries = computed(() => {
  const ids = props.game ? [props.game] : Object.keys(games) as GameId[];
  const rows: { title: string; played: number; wins: number }[] = ids.map(id => {
    const row = results.value?.find(result => result.game === id);
    return { title: games[id].title, played: row?.played ?? 0, wins: row?.wins ?? 0 };
  });
  if (!props.game) rows.unshift({
    title: "All games",
    played: rows.reduce((sum, row) => sum + row.played, 0),
    wins: rows.reduce((sum, row) => sum + row.wins, 0),
  });
  return rows;
});

const highlights = computed(() => summaries.value[0]);
const statsFailed = ref(false);
let statsRequest = 0;

async function loadStats() {
  const current = ++statsRequest;
  results.value = undefined;
  statsFailed.value = false;
  try {
    const rows = await accountRequest("profile/stats" + (props.game ? "?game=" + props.game : ""));
    if (current === statsRequest) results.value = rows;
  } catch {
    if (current === statsRequest) statsFailed.value = true;
  }
}

onMounted(loadStats);
</script>
<template>
  <template v-if="compact">
    <section v-if="results && highlights" class="highlights">
      <h3>{{ highlights.title }}</h3>
      <dl>
        <div><dt>Played</dt><dd>{{ highlights.played }}</dd></div>
        <div><dt>Wins</dt><dd>{{ highlights.wins }}</dd></div>
        <div><dt>Win rate</dt><dd>{{ highlights.played ? Math.round(100 * highlights.wins / highlights.played) + "%" : "-" }}</dd></div>
      </dl>
    </section>
    <button v-else-if="statsFailed" @click="loadStats">Retry loading stats</button>
    <p v-else role="status">Loading stats...</p>
  </template>
  <div v-else class="stack">
    <template v-if="results">
      <p class="muted">Online rounds played as @{{ username }}</p>
      <section v-for="row in summaries" :key="row.title" class="stats">
        <h2>{{ row.title }}<span class="game-period">.</span></h2>
        <dl>
          <div><dt>Played</dt><dd>{{ row.played }}</dd></div>
          <div><dt>Wins</dt><dd>{{ row.wins }}</dd></div>
          <div><dt>Losses</dt><dd>{{ row.played - row.wins }}</dd></div>
          <div><dt>Win rate</dt><dd>{{ row.played ? Math.round(100 * row.wins / row.played) + "%" : "-" }}</dd></div>
        </dl>
      </section>
      <p v-if="!summaries[0]?.played">Finish an online round to see your first result.</p>
    </template>
    <button class="button" v-else-if="statsFailed" @click="loadStats">Retry loading stats</button>
    <p v-else role="status">Loading stats...</p>
  </div>
</template>
<style scoped>
.highlights { background: #141414; border-radius: 10px; padding: 16px 8px; text-align: center; }
.highlights h3 { margin: 0 0 14px; font-size: 0.9rem; color: var(--muted); }
.highlights dl { display: grid; grid-template-columns: repeat(3, 1fr); margin: 0; }
.highlights dl div { display: flex; flex-direction: column-reverse; gap: 6px; }
.highlights dt { font-size: clamp(0.65rem, 2vw, 0.82rem); }
.highlights dd { margin: 0; font-size: clamp(1.25rem, 5vw, 2rem); color: var(--cyan); }
.highlights div:nth-child(2) dd { color: var(--lime); }
.highlights div:last-child dd { color: var(--yellow); }

.stats { background: var(--panel); padding: clamp(16px, 4vw, 28px); border-radius: 16px; }
.stats dl { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin: 24px 0 0; }
.stats dt { color: var(--muted); font-size: 0.9rem; }
.stats dd { margin: 8px 0 0; font-size: clamp(1.5rem, 4vw, 2.4rem); color: var(--cyan); }
.stats div:nth-child(2) dd { color: var(--lime); }
.stats div:nth-child(3) dd { color: #ff9292; }
.stats div:last-child dd { color: var(--yellow); }
@media (max-width: 560px) { .stats dl { grid-template-columns: repeat(2, 1fr); } }
</style>

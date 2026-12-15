<script setup lang="ts">
import type { GameId } from "@byaidan/sdk/contracts";
import colorNotes from "../../../../../apps/the-color-game/src/patch-notes.json";
import hubNotes from "../../../../../apps/main-menu/src/platform/patch-notes.json";
defineProps<{ game?: GameId; lobby?: boolean }>();
</script>

<template>
  <div class="notes">
    <div class="heading">
      <h1>Patch notes<span>.</span></h1>
      <a v-if="game" href="#game">Back to {{ lobby ? "lobby" : "The Color Game" }}</a>
    </div>
    <article v-for="entry in (game ? colorNotes : hubNotes)" :key="entry.date + entry.title">
      <time :datetime="entry.date">{{
        new Date(entry.date).toLocaleDateString("en-US", {
          dateStyle: "long",
          timeZone: "UTC",
        })
      }}</time>
      <h2>{{ entry.title }}</h2>
      <ul>
        <li v-for="change in entry.changes" :key="change">{{ change }}</li>
      </ul>
    </article>
  </div>
</template>

<style scoped>
.notes {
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
h1 {
  font-size: clamp(2.4rem, 8vw, 5rem);
  line-height: 1;
}
h1 span, a { color: var(--cyan); }
article {
  max-width: 76ch;
}
article + article {
  border-top: 1px solid #444;
  margin-top: clamp(1.25rem, 3vw, 1.75rem);
  padding-top: 1.25rem;
}
time,
li::marker {
  color: var(--cyan);
}
time {
  font-size: 0.8rem;
  font-weight: 700;
}
h2 {
  margin: 0.35rem 0 0.75rem;
  font-size: 1.25rem;
}
ul {
  padding-left: 1.1rem;
  margin: 0;
  line-height: 1.5;
  font-size: 1rem;
}
li + li {
  margin-top: 0.5rem;
}
</style>

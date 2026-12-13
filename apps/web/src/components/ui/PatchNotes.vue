<script setup lang="ts">
import type { GameId } from "@byaidan/platform/contracts";
import colorNotes from "../../patch-notes.json";
import hubNotes from "../../platform/patch-notes.json";
defineProps<{ game?: GameId }>();
</script>

<template>
  <div
    class="notes"
    tabindex="0"
    aria-label="Patch notes"
    role="region"
  >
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
  max-height: min(62dvh, 32rem);
  padding-right: 10px;
  overflow-y: auto;
  text-align: left;
  scrollbar-color: #666 transparent;
}
article + article {
  border-top: 1px solid #444;
  margin-top: 1.25rem;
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
  font-size: 0.93rem;
}
li + li {
  margin-top: 0.5rem;
}
</style>

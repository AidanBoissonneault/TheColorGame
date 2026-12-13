<script setup lang="ts">
import notes from "../../patch-notes.json";
</script>

<template>
  <div
    class="menu-form-content notes"
    tabindex="0"
    aria-label="Patch notes"
    role="region"
  >
    <article v-for="entry in notes" :key="entry.date + entry.title">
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
  max-height: 26rem;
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

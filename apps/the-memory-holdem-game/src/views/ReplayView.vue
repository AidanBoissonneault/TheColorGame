<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, computed } from "vue";
import TableView from "./TableView.vue";
import type { Table } from "../game/engine";
const props = defineProps<{
  start: number;
  load: (after: number) => Promise<{ frames: Table[]; next: number | null }>;
}>();
defineEmits<{ close: [] }>();
const frames = shallowRef<Table[]>([]);
const index = ref(0);
const current = computed(() => frames.value[index.value]);
const playing = ref(false);
const error = ref("");
const loading = ref(false);
let cursor: number | null = props.start - 1;
let timer: number;
async function more() {
  if (loading.value || cursor === null) return;
  loading.value = true;
  error.value = "";
  try {
    const page = await props.load(cursor);
    frames.value = [
      ...frames.value,
      ...page.frames.filter((t) => t.phase !== "lobby"),
    ];
    cursor = page.frames.some((t) => t.phase === "finished") ? null : page.next;
    if (cursor === null && !frames.value.length)
      error.value = "No replay available.";
  } catch {
    error.value = "Could not load replay.";
    playing.value = false;
  } finally {
    loading.value = false;
  }
}
async function step() {
  if (index.value + 1 === frames.value.length) await more();
  if (index.value + 1 < frames.value.length) index.value++;
  else playing.value = false;
}
onMounted(() => {
  void more();
  timer = window.setInterval(() => {
    if (playing.value && !loading.value) void step();
  }, 1550);
});
onUnmounted(() => clearInterval(timer));
</script>
<template>
  <div class="replay">
    <nav aria-label="Replay controls">
      <button class="button quiet" @click="$emit('close')">
        Back to results
      </button>
      <button
        class="button secondary"
        :disabled="!index"
        @click="
          playing = false;
          index--;
        "
      >
        Previous
      </button>
      <button
        class="button primary"
        :disabled="!current"
        @click="
          if (!playing && index === frames.length - 1 && cursor === null)
            index = 0;
          playing = !playing;
        "
      >
        {{ playing ? "Pause" : "Play" }}
      </button>
      <button
        class="button secondary"
        :disabled="
          loading || (!error && index === frames.length - 1 && cursor === null)
        "
        @click="
          playing = false;
          step();
        "
      >
        Next
      </button>
    </nav>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="!current">Loading replay...</p>
    <TableView
      v-if="current"
      :key="index"
      replay
      :table="current"
      :me="current.id === 'local' ? 0 : -1"
      :now="0"
      busy
    />
  </div>
</template>
<style scoped>
.replay {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
nav {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 14px;
  margin: 4px auto;
}
@media (max-width: 760px), (max-height: 500px) {
  nav {
    gap: 5px;
  }
  nav .button {
    padding: 4px;
    min-height: 30px;
    font-size: 11px;
  }
}
p {
  text-align: center;
}
</style>

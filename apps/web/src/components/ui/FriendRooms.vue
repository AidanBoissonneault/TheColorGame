<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import type { GameId } from "@byaidan/platform/contracts";

const props = defineProps<{ game: GameId; busy: boolean }>();
defineEmits<{ select: [code: string, watch: boolean] }>();
type Seat = { username: string; code: string; status: "In lobby" | "Playing" | "Full" };
const rooms = ref<Seat[]>([]);
const failed = ref(false);
const controller = new AbortController();
let timer: number;
async function update() {
  try {
    if (document.hidden) return;
    const response = await fetch("/api/friends/rooms/" + props.game, { signal: controller.signal });
    if (!response.ok) throw new Error();
    rooms.value = await response.json();
    failed.value = false;
  } catch {
    rooms.value = [];
    failed.value = true;
  } finally {
    if (!controller.signal.aborted) timer = window.setTimeout(update, 10000);
  }
}
onMounted(update);
onUnmounted(() => {
  controller.abort();
  clearTimeout(timer);
});
</script>
<template>
  <section v-if="rooms.length" class="friends">
    <h3>Friends online</h3>
    <button v-for="seat in rooms" :key="seat.code + seat.username" :disabled="busy"
      @click="$emit('select', seat.code, seat.status !== 'In lobby')">
      <span>@{{ seat.username }}<small>{{ seat.status }} ? {{ seat.code }}</small></span>
      <b>{{ seat.status === "In lobby" ? "Join" : "Watch" }}</b>
    </button>
  </section>
  <p v-else-if="failed" class="small muted">Couldn?t load friend rooms. Retrying?</p>
</template>
<style scoped>
.friends { margin: 16px auto; width: 100%; text-align: left; }
.friends button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  background: #151515;
  color: white;
  border: 2px solid #444;
  border-radius: 10px;
  font: inherit;
  text-align: left;
  padding: 12px;
  width: 100%;
  margin-top: 8px;
  cursor: pointer;
}
span { overflow-wrap: anywhere; }
small { display: block; color: var(--muted); margin-top: 6px; }
b { color: var(--cyan); }
button:hover { border-color: var(--cyan); }
</style>

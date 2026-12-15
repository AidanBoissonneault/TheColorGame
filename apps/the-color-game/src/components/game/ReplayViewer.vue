<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { loadEvents, type ReplayEvent, type Session } from "../../services/api";
import { replayLabel } from "../../services/replay-label";
import GameBoard from "../board/GameBoard.vue";
const props = defineProps<{ session: Session }>();
const events = ref<ReplayEvent[]>([]);
const selectedIndex = ref(0);
const nextAfter = ref<number | null>(-1);
const loading = ref(false);
const error = ref("");
const selected = computed(() => events.value[selectedIndex.value]);
const proof = computed(() =>
  selected.value && "proof" in selected.value.action
    ? selected.value.action.proof
    : selected.value?.room.proof,
);
const pieces = computed(() => [
  ...(selected.value?.room.pieces ?? []),
  ...(proof.value?.partners ?? []),
]);
async function loadMore() {
  if (loading.value || nextAfter.value === null) return;
  loading.value = true;
  error.value = "";
  try {
    const result = await loadEvents(props.session, nextAfter.value);
    events.value.push(...result.events);
    nextAfter.value = result.nextAfter;
    selectedIndex.value = Math.max(0, events.value.length - 1);
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : "Replay could not be loaded.";
  } finally {
    loading.value = false;
  }
}
onMounted(loadMore);
</script>
<template>
  <section class="stack" aria-label="Game replay">
    <p class="muted small">
      Step through the exact positions stored by the server. Replays never
      change the game.
    </p>
    <p v-if="error" class="error-message" role="alert">{{ error }}</p>
    <template v-if="selected">
      <div class="replay-controls">
        <button
          class="button secondary"
          data-testid="replay-previous"
          aria-label="Previous replay step"
          :disabled="selectedIndex === 0"
          @click="selectedIndex--"
        >
          ←</button
        ><label class="replay-slider"
          >Step {{ selectedIndex + 1 }} of {{ events.length
          }}<input
            v-model.number="selectedIndex"
            data-testid="replay-slider"
            type="range"
            min="0"
            :max="events.length - 1"
            aria-label="Replay step" /></label
        ><button
          class="button secondary"
          data-testid="replay-next"
          aria-label="Next replay step"
          :disabled="selectedIndex >= events.length - 1"
          @click="selectedIndex++"
        >
          →
        </button>
      </div>
      <p class="replay-caption" data-testid="replay-caption">
        {{ replayLabel(selected) }}
        <span class="muted small">revision {{ selected.revision }}</span>
      </p>
      <GameBoard
        v-if="selected.room.arena"
        :arena="selected.room.arena"
        :pieces="pieces"
        :paths="proof?.paths ?? []"
      />
      <div v-else class="notice">
        {{
          selected.room.phase === "lobby"
            ? "Players are joining and getting ready."
            : "Players are building their arenas."
        }}
      </div>
    </template>
    <button
      v-if="nextAfter !== null"
      class="button secondary"
      data-testid="replay-load-more"
      :disabled="loading"
      @click="loadMore"
    >
      {{ loading ? "Loading history…" : "Load more history" }}
    </button>
  </section>
</template>

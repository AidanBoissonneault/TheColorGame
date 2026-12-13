<script setup lang="ts">
import { clockIds, clocks, type ClockId } from "@color-link/shared";
import { computed } from "vue";
const props = defineProps<{
  selected: ClockId;
  busy?: boolean;
  readonly?: boolean;
}>();
defineEmits<{ choose: [id: ClockId] }>();
const timer = computed(() => clocks[props.selected]);
</script>
<template>
  <div class="clock-picker">
    <div v-if="!readonly" class="speeds" role="group" aria-label="Time control">
      <button
        v-for="id in clockIds"
        :key="id"
        :data-testid="'clock-' + id"
        :disabled="busy"
        :aria-pressed="selected === id"
        @click="$emit('choose', id)"
      >
        <small>{{ clocks[id].group }}</small>{{ clocks[id].label }}
      </button>
    </div>
    <div class="description" aria-live="polite">
      <b>{{ timer.group }}</b> ·
      <template v-if="selected === 'classic'"
        >Turn: 180 seconds. Proof: 300 seconds.</template
      >
      <template v-else
        >{{ timer.turnSeconds / 60 }} min per player<span
          v-if="timer.incrementSeconds"
        >
          + {{ timer.incrementSeconds }} sec per move</span
        >. Proof: {{ timer.proofSeconds }} seconds.</template
      >
    </div>
  </div>
</template>
<style scoped>
.clock-picker {
  width: 100%;
  text-align: left;
}
.speeds {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px 7px;
  margin: 5px 0 14px;
}
button {
  border: 1px solid #ffffff12;
  background: #343436;
  color: white;
  font: inherit;
  font-size: 0.94rem;
  cursor: pointer;
  min-height: 48px;
  border-radius: 10px;
  box-shadow: 0 4px #111;
  padding: 6px 2px;
}
button:first-child {
  grid-column: 1/-1;
}
small {
  display: block;
  color: #fcd561;
  font-size: 0.72rem;
  margin-bottom: 3px;
}
button:first-child small {
  display: inline;
  margin-right: 10px;
  color: #68ebb0;
}
button:nth-child(n + 4) small {
  color: #ff96cc;
}
button:nth-child(n + 6) small {
  color: #86dfff;
}
button:hover {
  border-color: var(--cyan);
}
button[aria-pressed="true"] {
  background: var(--cyan);
  color: #062332;
  box-shadow: 0 4px #006b8c;
}
button[aria-pressed="true"] small {
  color: inherit;
}
.description {
  color: #ddd;
  font-size: 0.83rem;
  line-height: 1.5;
}
b {
  color: var(--cyan);
}
</style>

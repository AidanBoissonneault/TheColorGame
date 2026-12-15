<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { Table } from "../game/engine";
import { source } from "../game/chips";
import ChipStack from "./ChipStack.vue";
const props = defineProps<{ table: Table; seat: number; colors: string[] }>();
defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const player = computed(() => props.table.seats[props.seat]);
const held = computed(
  () => player.value.chips?.held ?? source(props.seat, player.value.stack),
);
onMounted(() => dialog.value?.showModal());
</script>
<template>
  <dialog
    ref="dialog"
    @close="$emit('close')"
    aria-labelledby="chip-owner"
    @click.self="dialog?.close()"
  >
    <section>
      <div class="heading">
        <ChipStack :amount="player.stack" :unit="table.config.chips" />
        <div>
          <h2 id="chip-owner">{{ table.players[seat].name }}</h2>
          {{ player.stack }} chips
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Player</th>
            <th>In stack</th>
            <th>Won from</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, i) in table.players" :key="p.id">
            <td>
              <span :style="{ background: colors[i] }"></span>{{ p.name }}
            </td>
            <td>{{ held[i] ?? 0 }}</td>
            <td>{{ i === seat ? "-" : (player.chips?.wonFrom[i] ?? 0) }}</td>
          </tr>
        </tbody>
      </table>
      <p>
        Chip colors indicate value. Won from counts chips taken from each
        opponent across all hands, even if spent later.
      </p>
      <button class="button primary" @click="dialog?.close()">
        Back to table
      </button>
    </section>
  </dialog>
</template>
<style scoped>
dialog {
  padding: 0;
  background: #17191df7;
  color: white;
  border: none;
  border-radius: 18px;
  width: min(94vw, 440px);
  text-align: center;
}
dialog::backdrop {
  background: #080e16a8;
}
section {
  padding: clamp(14px, 4vw, 28px);
  display: grid;
  gap: 16px;
}
.heading {
  display: flex;
  gap: 18px;
  align-items: center;
  justify-content: center;
  --chip-width: 38px;
  overflow-wrap: anywhere;
}
h2 {
  color: #68efc2;
}
table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
td,
th {
  padding: 7px 3px;
  text-align: right;
  border-bottom: 1px solid #353b43;
  overflow-wrap: anywhere;
}
th {
  font-weight: normal;
  color: #ffda75;
}
td:first-child,
th:first-child {
  text-align: left;
  width: 41%;
}
span {
  display: inline-block;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  margin-right: 5px;
}
p {
  font-size: 0.85rem;
  color: #c9cccf;
}
@media (prefers-reduced-motion: no-preference) {
  dialog[open] {
    animation: open 0.2s ease-out;
  }
  @keyframes open {
    from {
      opacity: 0;
      transform: translateY(14px);
    }
  }
}
</style>

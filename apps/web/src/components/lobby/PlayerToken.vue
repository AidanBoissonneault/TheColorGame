<script setup lang="ts">
import { computed } from "vue";
import { colorHex, PALETTE } from "@byaidan/sdk/visuals";
const props = defineProps<{ seat: number; icon?: string | null }>();
const color = computed(
  () => props.icon ? colorHex(props.icon) : PALETTE[props.seat % PALETTE.length]?.color ?? "#ffffff",
);
</script>
<template>
  <span
    class="player-avatar player-token"
    :style="{ '--player-color': color }"
    aria-hidden="true"
  ></span>
</template>

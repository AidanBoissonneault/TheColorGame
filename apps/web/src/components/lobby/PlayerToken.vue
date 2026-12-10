<script setup lang="ts">
import { computed } from "vue";
import { PALETTE } from "@color-link/shared";
const props = defineProps<{ seat: number }>();
const color = computed(
  () => PALETTE[props.seat % PALETTE.length]?.color ?? "#ffffff",
);
</script>
<template>
  <span
    class="player-avatar player-token"
    :style="{ '--player-color': color }"
    aria-hidden="true"
  ></span>
</template>

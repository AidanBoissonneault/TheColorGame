<script setup lang="ts">
import { computed } from "vue";
import { PALETTE } from "@color-link/shared";
import { useRoom } from "../../composables/useRoom";
const { room } = useRoom();
const currentColor = computed(() => {
  const player = room.value?.players.find(
    (player) => player.id === room.value?.currentPlayerId,
  );
  return player ? PALETTE[player.seat % PALETTE.length]?.color : undefined;
});
// Seed once per app mount; the backdrop stays mounted across every screen.
const values = new Uint32Array(5);
try {
  crypto.getRandomValues(values);
} catch {
  for (let i = 0; i < values.length; i++)
    values[i] = Math.floor(Math.random() * 0x100000000);
}
const splashes = ["#334039", "#3a3332", "#303a40", "#3a3830", "#38323e"];
const style = {
  "--ambient-shift": `${(values[0]! % 35) - 17}vw`,
  "--ambient-angle": `${(values[1]! % 21) - 10}deg`,
  "--ambient-phase": `-${values[2]! % 18000}ms`,
  "--ambient-color-a": splashes[values[3]! % splashes.length],
  "--ambient-color-b": splashes[values[4]! % splashes.length],
};
</script>
<template>
  <div
    class="ambient-background"
    :style="{ ...style, '--current-player-color': currentColor }"
    aria-hidden="true"
  >
    <span class="ambient-wave wave-one"></span>
    <span class="ambient-wave wave-two"></span>
    <span class="ambient-wave wave-three"></span>
    <span class="ambient-wave wave-four"></span>
    <span class="ambient-splash splash-one"></span>
    <span class="ambient-splash splash-two"></span>
  </div>
</template>

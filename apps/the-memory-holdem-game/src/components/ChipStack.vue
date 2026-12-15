<script setup lang="ts">
import { computed } from "vue";
import { tokens } from "../game/tokens";
const props = defineProps<{ amount: number; unit: number; seed?: number }>();
const layers = computed(() => tokens(props.amount, props.unit, props.seed));
</script>
<template>
  <span
    v-if="layers.length"
    class="tower"
    aria-hidden="true"
    :style="{ '--layers': layers.length }"
  >
    <span
      v-for="(chip, i) in layers"
      :key="i"
      class="disc"
      :style="{ '--ink': chip.color }"
    >
      <span v-if="i === layers.length - 1" class="face">
        <i v-for="n in 8" :key="n" :style="{ rotate: n * 45 + 'deg' }" />
        <span :style="{ '--digits': chip.label.length }">{{ chip.label }}</span>
      </span>
    </span>
  </span>
</template>
<style scoped>
.tower {
  --w: var(--chip-width, 44px);
  display: flex;
  flex-direction: column-reverse;
  width: var(--w);
  height: calc(var(--w) * (0.62 + 0.125 * var(--layers)));
  padding-top: calc(var(--w) * 0.62);
  box-sizing: border-box;
  filter: drop-shadow(0 2px 1px #06121990);
}
.disc {
  position: relative;
  flex: 1;
}
.disc::before {
  content: "";
  position: absolute;
  inset: auto 0 0;
  height: calc(var(--w) * 0.62 + 100%);
  border-radius: 50% / calc(var(--w) * 0.31);
  background: var(--ink);
  box-shadow:
    inset 0 -1px #111525,
    inset 0 -5px #11152544;
}
.disc::after {
  content: "";
  position: absolute;
  inset: 0 44% 1px;
  background: #fff3d7;
  box-shadow:
    calc(var(--w) * 0.35) calc(var(--w) * -0.09) #fff3d7,
    calc(var(--w) * -0.35) calc(var(--w) * -0.09) #fff3d7;
}
.face {
  position: absolute;
  bottom: 100%;
  left: 0;
  width: var(--w);
  height: var(--w);
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--ink);
  transform-origin: bottom;
  transform: rotateX(51.7deg);
  box-shadow: inset 0 0 0 1px #151623;
  color: #fff9e9;
}
.face i {
  position: absolute;
  top: 2%;
  width: 12%;
  height: 13%;
  background: #fff3d7;
  transform-origin: center calc(var(--w) * 0.48);
}
.face span {
  display: grid;
  place-items: center;
  width: 68%;
  height: 68%;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px #fff3d7;
  font: normal calc(var(--w) * min(0.45, 0.84 / var(--digits))) / 1
    var(--font-display);
}
</style>

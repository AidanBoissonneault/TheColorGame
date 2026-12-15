<script setup lang="ts">
import { rank, suit } from "../game/rank";
defineProps<{ card: number }>();
const name = (c: number) =>
  c < 0
    ? "Face down"
    : (String(rank(c)) in faces ? faces[rank(c)] : rank(c)) +
      " of " +
      ["hearts", "clubs", "diamonds", "spades"][suit(c)];
const faces: Record<number, string> = {
  11: "Jack",
  12: "Queen",
  13: "King",
  14: "Ace",
};
</script>
<template>
  <span
    class="equ-card"
    role="img"
    :aria-label="name(card)"
    :key="card"
    :style="{
      backgroundPosition:
        card < 0
          ? '0 33.33333%'
          : (((card % 13) + 1) * 3500) / 499 +
            '% ' +
            (suit(card) * 100) / 3 +
            '%',
    }"
  />
</template>
<style scoped>
.equ-card {
  display: block;
  width: var(--card, clamp(32px, 5vw, 68px));
  aspect-ratio: 35/47;
  background: #fff url("../assets/cards/deck-hc.png") no-repeat;
  background-size: 1525.714286% 400%;
  image-rendering: pixelated;
  border-radius: 5%;
  box-shadow:
    0 2px #c6bfaf,
    0 5px 5px #0004;
  animation: deal-in 0.25s ease-out;
}
@keyframes deal-in {
  from {
    transform: translateY(-10px) rotateY(85deg);
    opacity: 0.2;
  }
}
@media (prefers-reduced-motion: reduce) {
  .equ-card {
    animation: none;
  }
}
</style>

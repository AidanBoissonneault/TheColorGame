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
  <span class="equ-card" role="img" :aria-label="name(card)" :key="card"
    ><span
      class="face"
      :style="{
        backgroundPosition:
          card < 0
            ? '0 33.33333%'
            : (((card % 13) + 1) * 3500) / 499 +
              '% ' +
              (suit(card) * 100) / 3 +
              '%',
      }"
  /></span>
</template>
<style scoped>
.equ-card {
  display: block;
  width: var(--card, clamp(32px, 5vw, 68px));
  aspect-ratio: 35/47;
  position: relative;
  image-rendering: pixelated;
  border-radius: 5%;
  box-shadow:
    0 2px #c6bfaf,
    0 5px 5px #0004;
  transform-style: preserve-3d;
}
.face {
  display: block;
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: #fff url("../assets/cards/deck-hc.png") no-repeat;
  background-size: 1525.714286% 400%;
  backface-visibility: hidden;
}
@media (prefers-reduced-motion: no-preference) {
  .equ-card {
    animation: deal-in 0.55s cubic-bezier(0.22, 0.72, 0.25, 1)
      var(--deal-delay, 0s) backwards;
  }
  .equ-card::before {
    content: "";
    position: absolute;
    inset: 0;
    background: #fff url("../assets/cards/deck-hc.png") 0 33.33333% /
      1525.714286% 400% no-repeat;
    border-radius: inherit;
    transform: rotateY(180deg);
    backface-visibility: hidden;
  }
}
@keyframes deal-in {
  0% {
    opacity: 0;
    transform: perspective(700px) translate3d(var(--deal-x, -45px), -105px, 0)
      rotateZ(-18deg) rotateY(180deg) scale(0.62);
  }
  22% {
    opacity: 1;
  }
  42% {
    transform: perspective(700px) translateY(-12px) rotateZ(-6deg)
      rotateY(135deg) scale(0.9);
  }
  78% {
    transform: perspective(700px) translateY(-4px) rotateY(-12deg) scale(1.08);
  }
  100% {
    transform: perspective(700px) rotateY(0deg);
  }
}
</style>

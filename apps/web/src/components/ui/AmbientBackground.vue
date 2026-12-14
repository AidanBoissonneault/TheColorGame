<script setup lang="ts">
defineProps<{ currentColor?: string }>();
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
<style scoped>
.ambient-background {
  position: fixed;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: color-mix(
    in srgb,
    var(--current-player-color, #242424) 12%,
    #1b1b1b
  );
  transition: background 500ms ease;
}
/* Keep moving artwork behind the screen edges as mobile browser bars resize. */
@media (pointer: coarse), (hover: none) {
  .ambient-background {
    --bleed: max(96px, 12lvh, env(safe-area-inset-top), env(safe-area-inset-bottom));
    inset-block: calc(-1 * var(--bleed));
    min-height: calc(100lvh + 2 * var(--bleed));
  }
}
.ambient-wave,
.ambient-splash {
  position: absolute;
  display: block;
  pointer-events: none;
}
.ambient-wave {
  width: 155%;
  height: 42%;
  left: -28%;
  border-radius: 48% 52% 45% 55% / 52% 44% 56% 48%;
  animation: ambient-drift 24s ease-in-out infinite alternate;
  animation-delay: var(--ambient-phase);
}
.wave-one {
  top: -23%;
  background: #1c1c1c;
  transform: translateX(var(--ambient-shift)) rotate(var(--ambient-angle));
}
.wave-two {
  top: 8%;
  background: #181818;
  transform: translateX(calc(var(--ambient-shift) * -1)) rotate(-8deg);
  animation-duration: 29s;
  animation-direction: alternate-reverse;
}
.wave-three {
  top: 48%;
  background: #1a1a1a;
  transform: translateX(var(--ambient-shift)) rotate(8deg);
  animation-duration: 32s;
}
.wave-four {
  top: 78%;
  background: #171717;
  transform: translateX(calc(var(--ambient-shift) * -1)) rotate(-5deg);
  animation-duration: 27s;
  animation-direction: alternate-reverse;
}
.ambient-splash {
  width: 28vw;
  height: 12vh;
  border-radius: 50%;
  opacity: 0.18;
  filter: blur(26px);
  animation: ambient-splash-drift 22s ease-in-out infinite alternate;
  animation-delay: var(--ambient-phase);
}
.splash-one {
  top: 20%;
  left: 5%;
  background: var(--ambient-color-a);
}
.splash-two {
  bottom: 14%;
  right: 5%;
  background: var(--ambient-color-b);
  animation-direction: alternate-reverse;
  animation-duration: 30s;
}
@keyframes ambient-drift {
  from {
    translate: -4vw -2vh;
    rotate: -2deg;
  }
  to {
    translate: 5vw 3vh;
    rotate: 3deg;
  }
}
@keyframes ambient-splash-drift {
  from {
    translate: -5vw 0;
  }
  to {
    translate: 7vw 5vh;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ambient-wave,
  .ambient-splash {
    animation: none;
  }
}

/* Tint every background layer together as the active player changes. */
.ambient-background::after {
  content: "";
  position: absolute;
  inset: 0;
  background: var(--current-player-color, transparent);
  opacity: 0.13;
  pointer-events: none;
  transition: background 500ms ease;
}

</style>

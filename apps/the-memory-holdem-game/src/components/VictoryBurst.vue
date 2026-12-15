<script setup lang="ts">
defineProps<{ accent: string; final: boolean }>();
const colors = ["#ffce43", "#ff6480", "#fff3b0", "#45dbb4", "#64ceff"];
</script>
<template>
  <div class="burst" aria-hidden="true">
    <span
      v-for="i in final ? 84 : 38"
      :key="i"
      :style="{
        left: ((i * 37) % 101) + '%',
        background: i % 3 === 0 ? accent : colors[i % colors.length],
        '--drift': (i % 2 ? 1 : -1) * (20 + ((i * 29) % 100)) + 'px',
        '--turn': (i % 2 ? 1 : -1) * (380 + ((i * 31) % 540)) + 'deg',
        animationDuration: (final ? 2.1 : 1.4) + (i % 9) * 0.13 + 's',
        animationDelay: 0.36 + ((i * 17) % 23) * 0.035 + 's',
      }"
    />
  </div>
</template>
<style scoped>
.burst {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 4;
}
span {
  position: absolute;
  top: -6%;
  width: 7px;
  height: 14px;
  animation: fall linear both;
}
span:nth-child(4n) {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
span:nth-child(5n) {
  width: 16px;
  height: 16px;
  clip-path: polygon(
    50% 0,
    62% 37%,
    100% 50%,
    62% 63%,
    50% 100%,
    38% 63%,
    0 50%,
    38% 37%
  );
}
@keyframes fall {
  0% {
    translate: 0 0;
    opacity: 0;
  }
  12%,
  72% {
    opacity: 1;
  }
  100% {
    translate: var(--drift) 110cqh;
    transform: rotateZ(var(--turn)) rotateX(620deg);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .burst {
    display: none;
  }
}
</style>

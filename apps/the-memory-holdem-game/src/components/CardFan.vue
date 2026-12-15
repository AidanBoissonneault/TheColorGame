<script setup lang="ts">
import Card from "./Card.vue";
</script>
<template>
  <div class="fan" aria-hidden="true">
    <Card
      v-for="(c, i) in [47, 9, 23, 37, 12]"
      :key="c"
      :card="c"
      :style="{ transform: 'rotate(' + (i - 2) * 15 + 'deg)' }"
    />
  </div>
</template>
<style scoped>
.fan {
  display: grid;
  place-items: center;
  --card: clamp(52px, 7.6vw, 94px);
  padding-bottom: 12px;
}
.fan span {
  grid-area: 1/1;
  transform-origin: 50% 180%;
  transition: translate 0.22s;
}
.fan:hover span {
  translate: 0 -6px;
}
@media (prefers-reduced-motion: reduce) {
  .fan span {
    transition: none;
  }
}
</style>

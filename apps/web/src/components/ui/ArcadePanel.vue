<script setup lang="ts">
defineProps<{ title?: string; eyebrow?: string }>();
</script>
<template>
  <section class="panel">
    <header v-if="title || eyebrow" class="panel-heading">
      <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
      <h2 v-if="title">{{ title }}</h2>
    </header>
    <slot />
  </section>
</template>

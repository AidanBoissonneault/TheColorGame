<script setup lang="ts">
defineProps<{ title?: string }>();
</script>
<template>
  <section class="panel">
    <header v-if="title" class="panel-heading">
      <h2 v-if="title">{{ title }}</h2>
    </header>
    <slot />
  </section>
</template>

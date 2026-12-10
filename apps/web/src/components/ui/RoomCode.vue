<script setup lang="ts">
withDefaults(defineProps<{ code?: string; preview?: boolean }>(), { code: 'COLOR!' });
const colors = ['#ff6b9d', '#ffba52', '#ffe66d', '#a8ed65', '#54e3ef', '#b792ff'];
</script>
<template><div class="slot-code" :data-testid="preview ? undefined : 'room-code'" :aria-label="preview ? 'Color reels' : `Room code ${code}`"><span v-for="(letter, index) in code" :key="index" class="slot-window" :style="{ '--reel-color': colors[index % colors.length], '--reel-delay': `${index * 65}ms` }"><span :key="letter" class="slot-letter">{{ letter }}</span></span></div></template>

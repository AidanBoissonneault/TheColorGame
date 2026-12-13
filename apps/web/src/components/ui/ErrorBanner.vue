<script setup lang="ts">
const message = defineModel<string>({ required: true });
defineOptions({ inheritAttrs: false });
</script>

<template>
  <Teleport to="body">
    <div v-if="message" class="error-banner" role="alert" v-bind="$attrs">
      {{ message }}
      <button class="button quiet" aria-label="Dismiss error" @click="message = ''">
        &times;
      </button>
    </div>
  </Teleport>
</template>

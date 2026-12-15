<script setup lang="ts">
import { ref } from "vue";
import { useRoom } from "../../composables/useRoom";
const { command, busy, leave } = useRoom();
const confirming = ref(false);
async function leaveLobby() {
  if (await command({ type: "leave_room" })) leave();
}
</script>
<template>
  <span class="player-card-actions">
    <button
      v-if="!confirming"
      class="button danger lobby-leave-button"
      data-testid="leave-lobby"
      :disabled="busy"
      @click="confirming = true"
    >
      Leave
    </button>
    <template v-else>
      <span class="small muted">Leave?</span>
      <button class="button secondary" @click="confirming = false">Stay</button>
      <button
        class="button danger"
        data-testid="confirm-leave-lobby"
        :disabled="busy"
        @click="leaveLobby"
      >
        Leave
      </button>
    </template>
  </span>
</template>

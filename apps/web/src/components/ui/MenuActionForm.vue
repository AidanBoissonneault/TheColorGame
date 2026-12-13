<script setup lang="ts">
import FriendRooms from "./FriendRooms.vue";
import RoomCode from "./RoomCode.vue";
const props = defineProps<{
  mode: "create" | "join" | "watch";
  player: { name: string; username: string } | null;
  name: string;
  code: string;
  busy: boolean;
  reelStart?: string;
  spinReels: boolean;
  reelDelay: number;
}>();
const emit = defineEmits<{
  "update:name": [value: string];
  "update:code": [value: string];
  friend: [code: string, watch: boolean];
  submit: [];
}>();
</script>
<template>
  <div class="menu-form-content">
    <RoomCode
      v-if="props.mode === 'create'"
      preview
      code="COLOR!"
      :from-code="reelStart"
      :spin="spinReels"
      :delay-offset="reelDelay"
    />
    <RoomCode
      v-else
      preview
      editable
      :code="props.code"
      :from-code="reelStart"
      :spin="spinReels"
      :delay-offset="reelDelay"
      :form-id="`room-action-${props.mode}`"
      @update:code="emit('update:code', $event)"
    />
    <p class="muted menu-caption">
      {{
        mode === "create"
          ? "Create a room and invite your friends."
          : mode === "watch"
            ? "Enter a room code above to watch together."
            : "Enter your three-letter room code above."
      }}
    </p>
    <FriendRooms v-if="player && mode === 'join'" :key="player.username" game="color"
      :busy="busy" @select="(code, watch) => emit('friend', code, watch)" />
    <form
      :id="`room-action-${mode}`"
      class="stack"
      @submit.prevent="emit('submit')"
    >
      <p v-if="player && mode !== 'watch'">
        {{ player.name }}<span class="handle">@{{ player.username }}</span>
      </p>
      <label v-else-if="mode !== 'watch'"
        >Player name<input
          :value="name"
          @input="
            emit('update:name', ($event.target as HTMLInputElement).value)
          "
          :data-testid="mode === 'create' ? 'create-name' : 'join-name'"
          autocomplete="nickname"
          placeholder="Your name"
          minlength="1"
          maxlength="24"
          required
      /></label>
      <button
        class="button primary"
        :data-testid="`${mode}-room`"
        :disabled="busy"
        type="submit"
      >
        {{
          busy
            ? "One moment..."
            : mode === "create"
              ? "Create room"
              : mode === "watch"
                ? "Watch room"
                : "Join room"
        }}
      </button>
    </form>
  </div>
</template>

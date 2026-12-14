<script setup lang="ts">
import type { BoardProps, BoardEvents } from "@byaidan/sdk/visuals/GameBoard";
import Board from "@byaidan/sdk/visuals/GameBoard";
import ForfeitControl from "../room/ForfeitControl.vue";
import { useRoom } from "../../composables/useRoom";

const { room, session } = useRoom();
const props = defineProps<BoardProps>();
const emit = defineEmits<BoardEvents>();
</script>

<template>
  <Board
    v-bind="props"
    :toolbar-target="room && !session?.viewer && room.phase !== 'lobby' ? '#topbar-view' : undefined"
    @cell="emit('cell', $event)"
    @stroke-start="emit('stroke-start', $event)"
    @stroke-move="emit('stroke-move', $event)"
    @stroke-end="emit('stroke-end', $event)"
    @stroke-cancel="emit('stroke-cancel')"
    @token-drop="emit('token-drop', $event)"
  >
    <template #toolbar>
      <ForfeitControl v-if="room && !session?.viewer && room.phase !== 'finished' && room.phase !== 'lobby'" />
    </template>
  </Board>
</template>

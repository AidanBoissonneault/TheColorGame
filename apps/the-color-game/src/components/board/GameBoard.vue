<script setup lang="ts">
import type { BoardProps, BoardEvents } from "@byaidan/sdk/visuals/GameBoard";
import Board from "@byaidan/sdk/visuals/GameBoard";
import { computed } from "vue";
import { PALETTE, colorHex } from "@byaidan/sdk/visuals";
import { useCompactLayout } from "../../composables/useCompactLayout";
import ForfeitControl from "../room/ForfeitControl.vue";
import { useRoom } from "../../composables/useRoom";

const { room, session } = useRoom();
const compact = useCompactLayout();
const previous = computed(() => room.value?.phase === "playing"
  ? room.value.players.find(player => player.id === room.value?.previousPlayerId) : undefined);
const props = defineProps<BoardProps>();
const emit = defineEmits<BoardEvents>();
</script>

<template>
  <Board
    v-bind="props"
    :toolbar-target="room && !session?.viewer && room.phase !== 'lobby' ? '#topbar-view' : undefined"
    :recent="previous ? room?.pieces.slice(room.turnNumber === 1 ? -1 : -2) : []"
    :player-color="previous?.icon ? colorHex(previous.icon) : previous && PALETTE[previous.seat % PALETTE.length]?.color"
    @hold="emit('hold',$event)"
    @cell="emit('cell', $event)"
    @stroke-start="emit('stroke-start', $event)"
    @stroke-move="emit('stroke-move', $event)"
    @stroke-end="emit('stroke-end', $event)"
    @stroke-cancel="emit('stroke-cancel')"
    @token-drop="emit('token-drop', $event)"
  >
    <template #toolbar>
      <Teleport to="#phase-action-dock" :disabled="!compact || !room || !['playing','proof','recovery'].includes(room.phase) || !!session?.viewer">
      <ForfeitControl v-if="room && !session?.viewer && room.phase !== 'finished' && room.phase !== 'lobby'" />
      </Teleport>
    </template>
  </Board>
</template>

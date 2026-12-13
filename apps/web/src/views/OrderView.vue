<script setup lang="ts">
import { computed } from "vue";
import { useRoom } from "../composables/useRoom";
import ArcadePanel from "../components/ui/ArcadePanel.vue";
import GameBoard from "../components/board/GameBoard.vue";
import { useCompactLayout } from "../composables/useCompactLayout";
const compact = useCompactLayout();
const { room, session, command, busy } = useRoom();
const chooser = computed(() =>
  room.value?.players.find((player) => player.id === room.value?.chooserId),
);
const activePlayers = computed(
  () => room.value?.players.filter((player) => !player.eliminated) ?? [],
);
const isMyChoice = computed(
  () =>
    !!chooser.value &&
    chooser.value.id === session.value?.playerId &&
    !chooser.value.eliminated,
);
</script>
<template>
  <div v-if="room?.arena" class="room-phase-screen order-screen two-column">
    <ArcadePanel title="The arena"
      ><GameBoard :arena="room.arena" :pieces="room.pieces"
    /></ArcadePanel>
    <ArcadePanel
      :title="
        isMyChoice
          ? 'Choose who starts'
          : `${chooser?.name ?? 'A player'} chooses who starts`
      "
    >
      <template v-if="isMyChoice"
        ><p class="muted order-instructions">
          The opening player places one piece. Every turn after that places two
          different colors.
        </p>
        <Teleport to="#phase-action-dock" :disabled="!compact"
          ><div
            class="phase-dock-content order-action-dock"
            data-testid="phase-controls"
          >
            <button
              v-for="player in activePlayers"
              :key="player.id"
              class="button primary"
              :data-testid="`choose-first-${player.id}`"
              :disabled="busy"
              @click="
                command({ type: 'choose_order', firstPlayerId: player.id })
              "
            >
              {{ player.name }} goes first{{
                player.id === session?.playerId ? " (you)" : ""
              }}
              <span v-if="player.username" class="handle">@{{ player.username }}</span>
            </button>
          </div></Teleport
        ></template
      >
      <p
        v-else-if="
          !room.players.find((player) => player.id === session?.playerId)
            ?.eliminated
        "
        class="muted"
      >
        The board is ready. Waiting for
        {{ chooser?.name ?? "the active chooser" }} to choose who starts.
      </p>
      <p v-else class="muted" role="status">
        You withdrew during setup. You are spectating while the active players
        continue.
      </p>
    </ArcadePanel>
  </div>
</template>

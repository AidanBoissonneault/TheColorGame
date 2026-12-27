<script setup lang="ts">
import { MAX_RECOVERY_REMOVALS } from "@byaidan/sdk/board";
import { clockId, clocks } from "@byaidan/sdk/timer";
import { computed } from "vue";
import { useRoom } from "../../composables/useRoom";
import { useCompactLayout } from "../../composables/useCompactLayout";
import PlayerList from "../lobby/PlayerList.vue";
import PlayerToken from "../../../../../packages/ui/src/components/lobby/PlayerToken.vue";
const { room, session } = useRoom();
const compact = useCompactLayout();
const actorId = computed(() =>
  room.value?.phase === "proof"
    ? room.value.challenge?.defenderId
    : room.value?.currentPlayerId,
);
const actor = computed(() =>
  room.value?.players.find((player) => player.id === actorId.value),
);
const orderedPlayers = computed(() => {
  if (!room.value) return [];
  const ids = room.value.order;
  const index = ids.indexOf(actorId.value ?? "");
  const order =
    index >= 0 ? [...ids.slice(index), ...ids.slice(0, index)] : ids;
  return room.value.players
    .filter((player) => !player.eliminated)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
});
</script>
<template>
  <Teleport to="#desktop-topbar" :disabled="compact || room?.phase === 'lobby'"
    ><div
      v-if="room"
      class="room-topbar"
      :class="{ 'in-menu': room.phase === 'lobby' }"
      data-testid="room-topbar"
    >
      <details v-if="room.phase !== 'lobby'" class="mobile-options">
        <summary aria-label="Game options">...</summary>
        <div
          class="mobile-options-panel"
          @click="
            ($event.target as Element).closest('button:not(:disabled)') &&
            ($event.currentTarget as Element)
              .closest('details')
              ?.removeAttribute('open')
          "
        >
          <div class="small muted" data-testid="game-room-settings">
            Board: {{ room.boardSizeRange?.min ?? 4 }} to {{ room.boardSizeRange?.max ?? 16 }} {{ room.tile ?? "square" }} tiles per side.<br />
            <template v-if="room.timers?.incrementSeconds === undefined">Turn: {{ room.timers?.turnSeconds ?? 180 }} seconds.</template>
            <template v-else>
              {{clocks[clockId(room.timers)].group}} · {{room.timers.turnSeconds / 60}} min per player + {{room.timers.incrementSeconds}} sec per move.
              <div v-for="player in orderedPlayers" :key="player.id">
                {{player.name}} · {{player.id===room.currentPlayerId && room.phase!=='proof' ? 'On the clock' : Math.ceil((room.remainingMs?.[player.id] ?? room.timers.turnSeconds*1000)/1000)+' sec'}}
              </div>
            </template><br />
            Proof: {{ room.timers?.proofSeconds ?? 300 }} seconds.
          </div>
          <div id="topbar-view"></div>
          <div id="topbar-tools"></div>
        </div>
      </details>
      <details v-if="compact && actor" class="turn-player">
        <summary aria-label="Show turn order">
          <PlayerToken :icon="actor.icon" :seat="actor.seat" /><span
            >{{ actor.id === session?.playerId ? "Your turn" : actor.name
            }}<small
              >{{ room.phase === "proof" ? "proving" : room.phase === "recovery" ? `Remove ${Math.min(MAX_RECOVERY_REMOVALS, room.pieces.length)}` : "up next" }} ▾</small
            ></span
          >
        </summary>
        <div class="turn-order-popover">
          <h2>Turn order</h2>
          <PlayerList
            :players="orderedPlayers"
            :host-id="room.hostId"
            :my-id="session?.playerId"
            :current-player-id="actorId"
          />
        </div>
      </details>
      <span v-else class="topbar-room"
        >ROOM <b>{{ room.code }}</b></span
      >
      <div id="topbar-timer"></div>
      <div id="topbar-token"></div>

    </div></Teleport
  >
</template>

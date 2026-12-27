<script setup lang="ts">
import { computed } from "vue";
import { useCompactLayout } from "../composables/useCompactLayout";
import { useRoom } from "../composables/useRoom";
import { useCountdown } from "@byaidan/sdk/timer/vue";
import PlayerList from "../components/lobby/PlayerList.vue";
import ResultsView from "./ResultsView.vue";
import PlacementPanel from "../components/game/PlacementPanel.vue";
import ProofPanel from "../components/game/ProofPanel.vue";
import RecoveryPanel from "../components/game/RecoveryPanel.vue";

const compact = useCompactLayout();
const { room, session, me } = useRoom();
const countdown = useCountdown(computed(() => room.value?.deadline));
const activePlayer = computed(() =>
  room.value?.phase === "proof"
    ? room.value.players.find(
        (player) => player.id === room.value?.challenge?.defenderId,
      )
    : room.value?.players.find(
        (player) => player.id === room.value?.currentPlayerId,
      ),
);
const actorMessage = computed(() => {
  if (room.value?.phase === "proof")
    return `${activePlayer.value?.name ?? "Player"} is defending`;
  return me.value?.eliminated
    ? `Watching ${activePlayer.value?.name ?? "the next player"}`
    : `${activePlayer.value?.name ?? "Player"}'s turn`;
});
</script>

<template>
  <div v-if="room" class="room-phase-screen game-screen">
    <header v-if="room.phase !== 'finished'" class="turn-hud" data-testid="turn-hud">
      <div class="turn-hud-left">
        <Teleport to="#topbar-timer" :disabled="!compact"
          ><div
            class="timer"
            data-testid="countdown"
            aria-label="Time remaining"
          >
            {{ countdown }}
          </div></Teleport
        >
        <div>
          <h1>
            {{
              room.phase === "proof"
                ? "Prove the paths"
                : room.phase === "recovery"
                  ? "Remove nodes first"
                  : "Make your move"
            }}
          </h1>
          <p class="muted">
            {{ actorMessage
            }}<span v-if="room.phase === 'proof'"> · proof challenge</span
            ><span v-else-if="me?.eliminated"> · spectating</span>
          </p>
        </div>
      </div>
    </header>
    <PlacementPanel v-if="room.phase === 'playing'" />
    <ProofPanel v-else-if="room.phase === 'proof'" />
    <RecoveryPanel v-else-if="room.phase === 'recovery'" :key="room.currentPlayerId ?? undefined" />
    <ResultsView v-else />
    <div class="desktop-player-roster">
      <PlayerList
        :players="room.players"
        :host-id="room.hostId"
        :my-id="session?.playerId"
        :current-player-id="room.currentPlayerId"
      />
    </div>
  </div>
</template>

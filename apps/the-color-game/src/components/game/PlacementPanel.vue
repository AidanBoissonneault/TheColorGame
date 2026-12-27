<script setup lang="ts">
import ErrorBanner from "../ui/ErrorBanner.vue";
import type { Cell } from "@byaidan/sdk/board";
import { computed, watch } from "vue";
import { useLivePreview } from "../../composables/useLivePreview";
import { PALETTE, colorHex } from "@byaidan/sdk/visuals";
import { useRoom } from "../../composables/useRoom";
import { usePlacement } from "../../composables/usePlacement";
import { useCompactLayout } from "../../composables/useCompactLayout";
import ArcadePanel from "../ui/ArcadePanel.vue";
import TokenPicker from "./TokenPicker.vue";
import GameBoard from "../board/GameBoard.vue";

const compact = useCompactLayout();
const { room, command, busy, isMyTurn, preview, me } = useRoom();
const {
  color,
  draft,
  error,
  required,
  pieces,
  counts,
  click,
  dropToken,
  validate,
  reset,
} = usePlacement(room);
const nextColor = computed(() =>
  PALETTE.find(({ id }) => !counts.value[id])?.id,
);
const available = computed(() =>
  PALETTE.filter(({ id }) =>
    id === nextColor.value ||
    (counts.value[id] === 1 && !draft.value.some((piece) => piece.color === id)),
  ).map(({ id }) => id),
);
const showChallenge = computed(() =>
  isMyTurn.value && !draft.value.length && room.value?.players.some(
    player => player.id === room.value?.previousPlayerId && !player.eliminated && player.id !== me.value?.id,
  ),
);
let manual: string | undefined;
watch(() => room.value?.turnNumber, () => { manual = undefined; });
function place(cell: Cell, fresh = false) {
  const old = draft.value.find(p => p.x === cell.x && p.y === cell.y);
  const singles = PALETTE.filter(({id}) =>
    (room.value?.pieces.filter(p => p.color === id).length === 1) &&
    !draft.value.some(p => p !== old && p.color === id)
  ).map(c => c.id);
  let choice = manual ?? (fresh ? nextColor.value : singles[0] ?? nextColor.value);
  if (old && !fresh && !manual) {
    const i = singles.indexOf(old.color);
    choice = i < 0 ? undefined : singles[i+1];
  }
  if (old) click(cell);
  if (choice) dropToken(choice,cell);
  manual = undefined;
}
const shownPieces = computed(() =>
  isMyTurn.value
    ? pieces.value
    : [...(room.value?.pieces ?? []), ...(preview.value?.pieces ?? [])],
);
const acceptedProof = computed(() =>
  !draft.value.length && !preview.value?.pieces?.length
    ? room.value?.submittedProof?.proof
    : null,
);
const boardPieces = computed(() => [
  ...shownPieces.value,
  ...(acceptedProof.value?.partners ?? []),
]);
useLivePreview(
  () => isMyTurn.value && room.value?.phase === "playing",
  () => ({ pieces: draft.value }),
);
async function commit() {
  if (validate() && (await command({ type: "place", pieces: draft.value })))
    reset();
}
</script>

<template>
  <div
    v-if="room?.arena"
    class="game-layout room-workspace placement-workspace"
  >
    <ArcadePanel class="game-board-panel"
      ><GameBoard
        :arena="room.arena"
        :pieces="boardPieces"
        :paths="acceptedProof?.paths ?? []"
        :selected="draft"
        :interactive="isMyTurn && !busy"
        :token-drops="isMyTurn && !busy"
        @cell="place"
        @hold="place($event,true)"
        @token-drop="manual = undefined; dropToken($event.color, $event.cell)"
    /></ArcadePanel>
    <ArcadePanel
      class="phase-controls-panel"
      :title="isMyTurn ? 'Your turn' : 'Waiting for turn'"
    >
      <p class="muted phase-instructions">
        {{
          isMyTurn
            ? `Place ${required} ${required === 1 ? "piece" : "pieces of different colors"}. Tap to cycle colors or clear. Hold for a new color. Your draft is visible to everyone.`
            : "Your rival is placing their pieces. Their draft appears here live."
        }}
      </p>
      <template v-if="isMyTurn || (compact && !me?.eliminated)">
        <Teleport to="#phase-action-dock" :disabled="!compact">
          <div
            class="phase-dock-content placement-action-dock"
            data-testid="phase-controls"
          >
            <div class="placement-token-state">
              <TokenPicker
                v-model="color"
                @pick="manual = $event"
                :ids="available"
                :new-color="nextColor"
                :counts="counts"
                :disabled="busy || !isMyTurn"
                drag-to-board
              />
              <p class="small">{{ draft.length }} / {{ required }} placed</p>
            </div>
            <ErrorBanner v-model="error" />
            <div class="placement-actions" data-testid="placement-actions">
              <button
                class="button secondary"
                v-if="!compact" data-testid="clear-draft"
                :disabled="busy || !draft.length"
                @click="reset"
              >
                Clear
              </button>
              <button
                class="button primary"
                v-if="!compact || !showChallenge" data-testid="commit-turn"
                :style="{ '--selected-token-color': colorHex(color) }"
                :disabled="busy || !isMyTurn || draft.length !== required"
                @click="commit"
                :aria-label="compact ? 'Confirm turn' : undefined"
              >
                {{ compact ? "Confirm" : "Confirm turn" }}
              </button>
            </div>
          </div>
        </Teleport>
      </template>
      <Teleport to="#phase-action-dock" :disabled="!compact"
        ><button
          v-if="!me?.eliminated && (!compact || showChallenge)"
          class="button warning challenge-action"
          data-testid="challenge"
          :disabled="
            busy || !showChallenge
          "
          @click="command({ type: 'challenge' })"
        >
          Challenge
        </button></Teleport
      >
      <div class="notice small phase-instructions">
        Connect matching colors with paths of at least 6 cells. Paths may never
        cross or share a tile.
      </div>
    </ArcadePanel>
  </div>
</template>

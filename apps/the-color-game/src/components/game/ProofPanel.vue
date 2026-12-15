<script setup lang="ts">
import { validateProof } from "../../proof";
import ErrorBanner from "../ui/ErrorBanner.vue";
import { computed, ref } from "vue";
import { type Cell } from "@byaidan/sdk/board";
import { useLivePreview } from "../../composables/useLivePreview";
import { useRoom } from "../../composables/useRoom";
import { useProof } from "../../composables/useProof";
import { useCompactLayout } from "../../composables/useCompactLayout";
import ArcadePanel from "../ui/ArcadePanel.vue";
import TokenPicker from "./TokenPicker.vue";
import GameBoard from "../board/GameBoard.vue";
const { room, session, command, busy, preview } = useRoom();
const compact = useCompactLayout();
const {
  draft,
  color,
  error,
  pieces,
  represented,
  counts,
  click,
  beginPathStroke,
  movePathStroke,
  endPathStroke,
  cancelPathStroke,
  dropPartner,
  reset,
  validate,
} = useProof(room);
const defending = computed(
  () => room.value?.challenge?.defenderId === session.value?.playerId,
);
const shownProof = computed(() =>
  defending.value ? draft.value : (preview.value?.proof ?? room.value?.proof),
);
const shownPieces = computed(() =>
  defending.value
    ? pieces.value
    : [...(room.value?.pieces ?? []), ...(shownProof.value?.partners ?? [])],
);
const available = computed(() =>
  represented.value.filter((id) => (counts.value[id] ?? 0) < 2),
);
// Wait for a second cell before treating a press as a drag.
const pendingTap = ref<Cell | null>(null);
function moveStroke(cell: Cell) {
  if (pendingTap.value) beginPathStroke(pendingTap.value);
  pendingTap.value = null;
  movePathStroke(cell);
}
function finishStroke(cell: Cell | null) {
  if (!pendingTap.value) endPathStroke();
  else if (cell) click(pendingTap.value);
  pendingTap.value = null;
  autoSubmit();
}
function autoSubmit() {
  if (!room.value?.arena || !defending.value || busy.value || draft.value.paths.length !== represented.value.length) return;
  try {
    validateProof(room.value.arena,room.value.pieces,draft.value);
  } catch { return; }
  void command({type:"submit_proof",proof:draft.value});
}
useLivePreview(
  () => defending.value && room.value?.phase === "proof",
  () => ({ proof: draft.value }),
);
async function submit() {
  if (validate()) await command({ type: "submit_proof", proof: draft.value });
}
</script>
<template>
  <div v-if="room?.arena" class="game-layout room-workspace proof-workspace">
    <ArcadePanel class="game-board-panel"
      ><GameBoard
        :arena="room.arena"
        :pieces="shownPieces"
        :paths="shownProof?.paths ?? []"
        :interactive="defending && !busy"
        :gestures="defending && !busy"
        :token-drops="defending && !busy"
        @cell="click($event); autoSubmit()"
        @stroke-start="pendingTap = $event"
        @stroke-move="moveStroke"
        @stroke-end="finishStroke"
        @stroke-cancel="pendingTap = null; cancelPathStroke()"
        @token-drop="dropPartner($event.color, $event.cell); autoSubmit()"
    /></ArcadePanel>
    <ArcadePanel
      class="phase-controls-panel"
      :title="defending ? 'Prove connections' : 'Proof in progress'"
    >
      <template v-if="defending">
        <Teleport to="#phase-action-dock" :disabled="!compact">
          <div
            class="phase-dock-content proof-action-dock"
            data-testid="phase-controls"
          >
            <TokenPicker
              v-if="compact || available.length"
              v-model="color"
              :counts="counts"
              :ids="available"
              :disabled="busy || !available.length"
              drag-to-board
            />
            <Teleport to="#topbar-tools" :disabled="!compact">
              <button class="button quiet" :disabled="busy" @click="reset">Reset proof</button>
            </Teleport>
            <ErrorBanner v-model="error" />
            <div class="proof-primary-actions">
              <button
                class="button primary"
                data-testid="submit-proof"
                :disabled="busy"
                @click="submit"
              >
                Confirm
              </button>
            </div>
          </div>
        </Teleport>
      </template>
      <p v-else class="muted">
        The previous mover must prove every represented color can connect. Every
        path appears live as they draw.
      </p>
    </ArcadePanel>
  </div>
</template>

<script setup lang="ts">
import ErrorBanner from "../components/ui/ErrorBanner.vue";
import { computed, watch } from "vue";
import { useRoom } from "../composables/useRoom";
import { useArenaEditor } from "../composables/useArenaEditor";
import ArcadePanel from "../components/ui/ArcadePanel.vue";
import GameBoard from "../components/board/GameBoard.vue";
import { useCompactLayout } from "../composables/useCompactLayout";

const compact = useCompactLayout();
const { room, session, me, command, busy } = useRoom();
const {
  arena,
  error,
  migrationNotice,
  canUndo,
  resize,
  click,
  beginShapeStroke,
  moveShapeStroke,
  endShapeStroke,
  cancelShapeStroke,
  undoShapeStroke,
  validate,
} = useArenaEditor(
  () => room.value?.players.filter((player) => !player.eliminated).length ?? 2,
  `color-link.arena-draft.${room.value?.code}.${session.value?.playerId}`,
  () => room.value?.boardSizeRange ?? { min: 4, max: 16 },
);
watch(arena, value => { value.tile = room.value?.tile ?? "square"; }, { immediate: true, flush: "sync" });
const sizes = computed(() => {
  const range = room.value?.boardSizeRange ?? { min: 4, max: 16 };
  return Array.from({ length: range.max - range.min + 1 }, (_, i) => i + range.min);
});
const submitted = computed(
  () =>
    !!room.value &&
    !!session.value &&
    Object.hasOwn(room.value.submissions, session.value.playerId),
);
const waiting = computed(() => submitted.value || !!me.value?.eliminated);
async function submit() {
  if (!validate()) return;
  await command({
    type: "submit_arena",
    arena: { ...arena.value, pieces: [] },
  });
}
</script>

<template>
  <div
    v-if="room"
    class="room-phase-screen arena-screen"
    data-testid="arena-screen"
  >
    <ArcadePanel
      v-if="waiting"
      :title="me?.eliminated ? 'Spectating setup' : 'Waiting for arenas'"
    >
      <p v-if="me?.eliminated" class="muted" role="status">
        You withdrew during setup. The remaining active players are finishing
        their arenas.
      </p>
      <ul class="submission-list">
        <li v-for="player in room.players" :key="player.id">
          <span>{{ player.name }}<span v-if="player.username" class="handle">@{{ player.username }}</span></span>
          <span class="badge">{{
            player.eliminated
              ? "Withdrew"
              : Object.hasOwn(room.submissions, player.id)
                ? room.submissions[player.id]
                  ? "Arena submitted"
                  : "Skipped"
                : "Building…"
          }}</span>
        </li>
      </ul>
    </ArcadePanel>
    <template v-else>
      <header class="active-screen-heading">
        <div>
          <h1>Arena editor</h1>
          <p class="muted">
            Drag across tiles to shape the arena. Start on a filled tile to
            remove; start in a hole to add.
          </p>
        </div>
      </header>
      <div class="editor-layout room-workspace">
        <ArcadePanel
          title="Arena settings"
          class="shape-editor"
          data-testid="shape-editor"
        >
          <Teleport to="#phase-action-dock" :disabled="!compact"
            ><div
              class="phase-dock-content arena-editor-controls"
              data-testid="phase-controls"
            >
              <div class="arena-editor-fields">
                <label
                  >Square preset<select
                    :value="arena.width"
                    data-testid="arena-size"
                    @change="
                      resize(Number(($event.target as HTMLSelectElement).value))
                    "
                  >
                    <option
                      v-for="size in sizes"
                      :key="size"
                      :value="size"
                    >
                      {{ size }} × {{ size }}
                    </option>
                  </select></label
                >
              </div>
              <p class="small muted arena-editor-help">
                Arena dimensions: {{ room.boardSizeRange?.min ?? 4 }} to {{ room.boardSizeRange?.max ?? 16 }} tiles per side. Each island must support a six-tile path
                and a complete opening cycle.
              </p>
              <p v-if="migrationNotice" class="notice small" role="status">
                {{ migrationNotice }}
              </p>
              <ErrorBanner v-model="error" />
              <div class="arena-editor-actions">
                <button
                  class="button secondary"
                  data-testid="undo-shape-stroke"
                  :disabled="busy || !canUndo"
                  @click="undoShapeStroke"
                >
                  Undo last stroke
                </button>
                <button
                  class="button secondary"
                  data-testid="skip-arena"
                  :disabled="busy"
                  @click="command({ type: 'submit_arena', arena: null })"
                >
                  Skip building
                </button>
                <button
                  class="button primary"
                  data-testid="submit-arena"
                  :disabled="busy"
                  @click="submit"
                >
                  Submit arena
                </button>
              </div>
            </div></Teleport
          >
        </ArcadePanel>
        <ArcadePanel class="arena-board-panel"
          ><GameBoard
            :arena="arena"
            interactive
            show-inactive
            gestures
            allow-inactive-gestures
            @cell="click"
            @stroke-start="beginShapeStroke"
            @stroke-move="moveShapeStroke"
            @stroke-end="endShapeStroke"
            @stroke-cancel="cancelShapeStroke"
        /></ArcadePanel>
      </div>
    </template>
  </div>
</template>

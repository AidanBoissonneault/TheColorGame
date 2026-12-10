<script setup lang="ts">
import { computed } from 'vue';
import { useRoom } from '../composables/useRoom';
import { useArenaEditor } from '../composables/useArenaEditor';
import ArcadePanel from '../components/ui/ArcadePanel.vue';
import ColorPalette from '../components/ui/ColorPalette.vue';
import GameBoard from '../components/board/GameBoard.vue';
const { room, session, command, busy } = useRoom();
const { arena, tool, color, counts, error, resize, click, validate } = useArenaEditor(() => room.value?.players.length ?? 2, `color-link.arena-draft.${room.value?.code}.${session.value?.playerId}`);
const submitted = computed(() => !!room.value && !!session.value && Object.hasOwn(room.value.submissions, session.value.playerId));
async function submit() { if (validate()) await command({ type: 'submit_arena', arena: arena.value }); }
</script>
<template>
  <div v-if="room" class="stack">
    <ArcadePanel v-if="submitted" title="Waiting for arenas">
      <ul class="submission-list"><li v-for="player in room.players" :key="player.id">{{ player.name }} <span class="badge">{{ Object.hasOwn(room.submissions, player.id) ? room.submissions[player.id] ? 'Arena submitted' : 'Skipped' : 'Building…' }}</span></li></ul>
    </ArcadePanel>
    <template v-else>
      <div class="view-heading"><h1>Arena editor</h1><button class="button secondary" data-testid="skip-arena" :disabled="busy" @click="command({ type: 'submit_arena', arena: null })">Skip building</button></div>
      <div class="editor-layout">
        <ArcadePanel title="Arena settings">
          <div class="stack">
            <label>Arena name<input v-model="arena.name" data-testid="arena-name" maxlength="60" /></label>
            <label>Square preset<select :value="arena.width" data-testid="arena-size" @change="resize(Number(($event.target as HTMLSelectElement).value))"><option v-for="size in [3, 5, 7, 9, 12, 16, 24, 32]" :key="size" :value="size">{{ size }} × {{ size }}</option></select></label>
            <div class="segmented" role="group" aria-label="Editor tool"><button type="button" :aria-pressed="tool === 'piece'" @click="tool = 'piece'">Place color</button><button type="button" :aria-pressed="tool === 'shape'" @click="tool = 'shape'">Toggle tile</button><button type="button" :aria-pressed="tool === 'erase'" @click="tool = 'erase'">Erase piece</button></div>
            <p class="small muted">{{ tool === 'piece' ? 'Select a color, then click a tile. Each color has two pieces.' : tool === 'shape' ? 'Click tiles to cut holes or add them back.' : 'Click a piece to remove it.' }}</p>
            <ColorPalette v-model="color" :counts="counts" />
            <p v-if="error" class="error-message" role="alert">{{ error }}</p>
            <button class="button primary" data-testid="submit-arena" :disabled="busy" @click="submit">Submit arena</button>
          </div>
        </ArcadePanel>
        <ArcadePanel><GameBoard :arena="arena" :pieces="arena.pieces" interactive show-inactive @cell="click" /></ArcadePanel>
      </div>
    </template>
  </div>
</template>

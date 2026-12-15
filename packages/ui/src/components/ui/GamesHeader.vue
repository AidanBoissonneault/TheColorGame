<script setup lang="ts">
import type { GameId } from "@byaidan/sdk/contracts";
import ByAidan from "./ByAidan.vue";
import AccountMenu from "./AccountMenu.vue";

defineProps<{ game?: GameId; lobby?: string; legal?: boolean; watching?: boolean; friends?: boolean; stats?: boolean; notes?: boolean }>();
const player = defineModel<{ name: string; username: string; icon?: string | null } | null>({ default: null });
</script>

<template>
  <header class="games-header">
    <a :href="game ? 'https://games.byaidan.com' : '/'" class="brand"><ByAidan /></a>
    <AccountMenu v-model="player" :game="game" :lobby="lobby" :legal="legal">
      <template v-if="!game" #default>
        <a :href="legal ? '/' : '#games'" :aria-current="!legal && !friends && !stats && !notes && !watching ? 'page' : undefined">Games</a>
        <a :href="legal || game === 'poker' ? '/#watch' : '#watch'" data-testid="watch-tab"
          :aria-current="!legal && watching ? 'page' : undefined">Watch</a>
        <a :href="legal ? '/#friends' : '#friends'" :aria-current="friends ? 'page' : undefined">Friends</a>
      </template>
      <template #pages>
        <a :href="legal || game === 'poker' ? '/#stats' : '#stats'" :aria-current="stats ? 'page' : undefined">Stats</a>
        <a :href="legal || game === 'poker' ? '/#patch-notes' : '#patch-notes'" data-testid="patch-tab"
          :aria-current="notes ? 'page' : undefined">Patch notes</a>
      </template>
    </AccountMenu>
  </header>
</template>

<style scoped>
.games-header {
  width: min(960px, 100%);
  margin-inline: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 72px;
  flex-shrink: 0;
}
.brand {
  display: flex;
  font-size: 1.25rem;
  text-decoration: none;
}
@media (max-width: 760px) {
  .games-header { flex-direction: column; gap: 0; padding-top: 18px; }
  .games-header :deep(.account-nav) { width: 100%; justify-content: space-between; gap: 4px; }
}
</style>

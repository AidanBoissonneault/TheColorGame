<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { games, type GameId } from "@byaidan/sdk/contracts";
import { request } from "./accountRequest";

type Invite = { username: string; game: GameId; code: string; sent: number };
const invites = ref<Invite[]>([]);
const dismissed = ref(new Set<number>());
const invite = computed(() => invites.value.find(row => row.sent && !dismissed.value.has(row.sent)));
let timer: number;
let loading = false;
async function refresh() {
  if (document.hidden || loading) return;
  loading = true;
  try {
    invites.value = await request("friends/invites");
  } catch {
    // Retry on the next poll.
  } finally {
    loading = false;
  }
}
onMounted(() => {
  void refresh();
  timer = window.setInterval(refresh, 15000);
  document.addEventListener("visibilitychange", refresh);
});
onUnmounted(() => {
  clearInterval(timer);
  document.removeEventListener("visibilitychange", refresh);
});
</script>
<template>
  <Teleport to="body">
    <Transition name="notice" mode="out-in">
      <aside v-if="invite" :key="invite.sent" role="status">
        <p>@{{ invite.username }} invited you to {{ games[invite.game].title }}<span class="game-period">.</span></p>
        <a class="button primary" :href="'/' + invite.game + '?room=' + invite.code">Join {{ invite.code }}</a>
        <button class="button" @click="dismissed.add(invite.sent)">Dismiss</button>
      </aside>
    </Transition>
  </Teleport>
</template>
<style scoped>
aside {
  position: fixed;
  z-index: 100;
  bottom: max(18px, env(safe-area-inset-bottom));
  left: 50%;
  translate: -50% 0;
  width: min(94vw, 390px);
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  padding: 18px;
  background: #202020f5;
  color: white;
  border-radius: 14px;
  box-shadow: 0 8px 28px #0008;
}
p { grid-column: 1 / -1; overflow-wrap: anywhere; }
.notice-enter-active, .notice-leave-active { transition: opacity 180ms, transform 180ms; }
.notice-enter-from, .notice-leave-to { opacity: 0; transform: translateY(12px); }
</style>

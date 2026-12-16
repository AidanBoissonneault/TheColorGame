<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch } from "vue";
import {
  games,
  isGame,
  roomCodeSchema,
} from "@byaidan/sdk/contracts";
import GamesHeader from "../../../../packages/ui/src/components/ui/GamesHeader.vue";
import AmbientBackground from "../../../../packages/ui/src/components/ui/AmbientBackground.vue";
import Fan from "../../../the-memory-holdem-game/src/components/CardFan.vue";
import GameBoard from "../../../the-color-game/src/components/board/GameBoard.vue";
import { arena, pieces } from "./color-preview";
import LegalView from "../views/LegalView.vue";
import { getLegalPage } from "../services/legal";

import PatchNotes from "../../../../packages/ui/src/components/ui/PatchNotes.vue";
import StatsPage from "../../../../packages/ui/src/components/ui/StatsPage.vue";
import Friends from "../../../../packages/ui/src/components/ui/Friends.vue";
import { request } from "../../../../packages/ui/src/components/ui/accountRequest";
import { usePresence } from "../../../../packages/ui/src/composables/usePresence";

const player = ref<{ name: string; username: string } | null>(null);
const sosUrl = ref("")
let generation = 0
async function refreshSos() {
  const current = ++generation
  sosUrl.value = ""
  if (!player.value) return
  const result = await fetch("/api/sos/access").then(r => r.ok ? r.json() : null).catch(() => null)
  if (generation === current && result?.url) sosUrl.value = result.url
}
onMounted(() => window.addEventListener("focus", refreshSos))
onUnmounted(() => window.removeEventListener("focus", refreshSos))
usePresence(player);
const tabs = ["#games", "#watch", "#friends", "#stats", "#patch-notes"];
const readTab = () => tabs.includes(location.hash) ? location.hash : "#games";
const tab = ref(readTab());
watch([player, tab], refreshSos)
const direction = ref("forward");
const stats = computed(() => tab.value === "#stats");
const notes = computed(() => tab.value === "#patch-notes");
const friends = computed(() => tab.value === "#friends");
const legal = getLegalPage(location.pathname);
const watching = computed(() => tab.value === "#watch");
const code = ref("");
function syncTab() {
  const next = readTab();
  direction.value = tabs.indexOf(next) > tabs.indexOf(tab.value) ? "forward" : "back";
  tab.value = next;
  error.value = "";
}
onUnmounted(() => window.removeEventListener("hashchange", syncTab));
const error = ref("");
const pending = ref(false);
async function resolve() {
  const parsed = roomCodeSchema.safeParse(code.value);
  if (!parsed.success) {
    error.value = "Enter a three-letter room code.";
    return;
  }
  if (pending.value) return;
  const watch = watching.value;
  pending.value = true;
  error.value = "";
  try {
    const res = await fetch("/api/v1/resolve/" + parsed.data);
    const result = await res.json();
    if (!res.ok || !isGame(result.game)) {
      error.value = result.error || "Room unavailable.";
      return;
    }
    if (watch === watching.value)
      location.assign("/" + result.game + (watch ? "?watch=" : "?room=") + parsed.data);
  } catch {
    error.value = "Could not connect. Try again.";
  } finally {
    pending.value = false;
  }
}
onMounted(() => {
  window.addEventListener("hashchange", syncTab);
  if (legal || tab.value !== "#games") return;
  const invite =
    location.pathname.match(/^\/r\/([a-z]{3})\/?$/i)?.[1] ||
    new URLSearchParams(location.search).get("room");
  if (invite) {
    code.value = invite.toUpperCase();
    void resolve();
  }
});
</script>
<template>
  <AmbientBackground />
  <div class="arcade page-shell">
    <GamesHeader v-model="player" :stats="stats && !legal" :notes="notes && !legal" :friends="friends && !legal" :legal="!!legal" :watching="watching" />
    <LegalView v-if="legal" :page="legal" />
    <Transition v-else :name="direction" mode="out-in">
    <main v-if="notes"><PatchNotes /></main>
    <main v-else-if="stats"><StatsPage :username="player?.username" /></main>
    <main v-else-if="friends">
      <div class="intro"><h1>Friends<span>.</span></h1></div>
      <Friends v-if="player" :key="player.username" :username="player.username" :request="request" />
      <p v-else>Sign in to manage friends.</p>
    </main>
    <main v-else :key="tab" :class="{ watching }">
      <section class="intro">
        <h1>{{ watching ? "Watch" : "Games" }}<span>.</span></h1>
        <form @submit.prevent="resolve">
          <label
            >Room code<input
              v-model="code"
              :data-testid="watching ? 'watch-code' : undefined"
              :autofocus="watching"
              maxlength="3"
              placeholder="ABC"
              autocomplete="off"
          /></label>
          <button class="button primary" :disabled="pending" :data-testid="watching ? 'watch-room' : undefined">
            {{ watching ? "Watch room" : "Join room" }}
          </button>
        </form>
      </section>
      <p v-if="error" role="alert">{{ error }}</p>
      <div v-if="!watching" class="shelf">
        <a
          v-for="(game, id) in games"
          :key="id"
          :href="'/' + id"
          :class="id"
          class="tile"
          :style="{ viewTransitionName: id + '-game' }"
        >
          <div class="art" aria-hidden="true">
            <Fan v-if="id === 'poker'" />
            <GameBoard v-else thumbnail :arena="arena" :pieces="pieces" inert />
          </div>
          <div class="caption">
            <small>{{ game.seats }}</small>
            <h2>{{ game.title }}<span class="game-period">.</span> <span class="arrow" aria-hidden="true">&gt;</span></h2>
            <p>{{ game.description }}</p>
          </div>
        </a>
        <a v-if="sosUrl" :href="sosUrl" class="tile soup">
          <div class="art" aria-hidden="true">SOS</div>
          <div class="caption"><small>Study</small><h2>Soup or Salad</h2><p>Review class notes and practice what you missed.</p></div>
        </a>
        <article class="tile stock">
          <div class="art" aria-hidden="true">
            <svg viewBox="0 0 240 144" fill="none" stroke-linecap="square">
              <path stroke="#414141" stroke-width="2" d="M20 30H220M20 72H220M20 114H220M48 12V132M96 12V132M144 12V132M192 12V132" />
              <g stroke="#929292" stroke-width="4" fill="#929292">
                <path d="M40 92V130M72 48V108M136 62V116M168 24V82" />
                <path d="M32 103H48V119H32ZM64 62H80V97H64ZM128 77H144V96H128ZM160 38H176V70H160Z" />
              </g>
              <g stroke="#676767" stroke-width="4" fill="#676767">
                <path d="M104 54V113M200 16V70" />
                <path d="M96 66H112V92H96ZM192 30H208V54H192Z" />
              </g>
            </svg>
          </div>
          <div class="caption">
            <small>Coming soon</small>
            <h2>The Hidden Stock Game<span class="game-period">.</span></h2>
            <p>Trade mystery stocks and use market clues to uncover their identities.</p>
          </div>
        </article>
      </div>
    </main>
    </Transition>
    <footer>
      <nav class="legal-links" aria-label="Footer">
        <a href="/privacy">Privacy</a><a href="/terms">Terms</a>
        <a href="https://byaidan.com">not games</a>
      </nav>
    </footer>
  </div>
</template>
<style scoped>
.arcade {
  position: relative;
  z-index: 1;
  width: min(960px, 90%);
  margin: auto;
}
.watching {
  display: grid;
  align-content: center;
  min-height: 56vh;
  text-align: center;
}
.watching .intro {
  flex-direction: column;
  align-items: center;
  gap: 32px;
}
.watching form { justify-content: center; text-align: left; }
@media (prefers-reduced-motion: no-preference) {
  .forward-enter-active, .forward-leave-active,
  .back-enter-active, .back-leave-active {
    transition: opacity 150ms, transform 150ms;
  }
  .forward-enter-from, .back-leave-to { opacity: 0; transform: translateX(6%); }
  .forward-leave-to, .back-enter-from { opacity: 0; transform: translateX(-6%); }
}
.intro,
form {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.intro {
  margin: clamp(28px, 7vh, 72px) 0 30px;
}
h1 {
  font-size: clamp(2.6rem, 8vw, 5rem);
  line-height: 1;
}
h1 span,
.color small,
.color h2 span {
  color: var(--cyan);
}
label {
  width: 110px;
}
form input {
  text-transform: uppercase;
  letter-spacing: 4px;
  height: 46px;
}
form button {
  height: 46px;
}
.soup .art { background:white; color:#2144c7; font-size:5rem }
.shelf {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}
.tile {
  background: var(--panel);
  border-radius: 18px;
  overflow: hidden;
  text-decoration: none;
  box-shadow: 0 6px #080808;
}
a.tile:hover {
  transform: translateY(-3px);
}
.art {
  display: grid;
  place-items: center;
  height: clamp(150px, 26vw, 224px);
  background: #143d50;
  overflow: hidden;
  grid-template-rows: minmax(0, 1fr);
}
.art :deep(.board-container), .art :deep(.board-scroll) {
  width: 100%;
  height: 100%;
  min-height: 0;
  max-height: none;
  pointer-events: none;
}
.poker .art { background:#145443; }
.poker small, .poker h2 span { color:#53e4b1; }
.stock .art { background: #2c2c2c; }
.stock svg { height: 82%; max-width: 90%; }
.stock small { color: #c0c0c0; }
.stock h2 { color: #a5a5a5; }
.caption {
  padding: 24px;
}

.arrow { float: right; }
.stock .game-period { color: #ffd360; }
h2 {
  margin: 10px 0;
  color: white;
  font-size: clamp(1.15rem, 2.5vw, 1.65rem);
}
p {
  color: #c6c6c6;
}
[role="alert"] {
  color: #ff887e;
  margin-bottom: 16px;
}
@media (max-width: 680px) {
  .shelf {
    grid-template-columns: 1fr;
  }
  .intro {
    gap: 22px;
  }
  .caption {
    padding: 18px;
  }
}
</style>

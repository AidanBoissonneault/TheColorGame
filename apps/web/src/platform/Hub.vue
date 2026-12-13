<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import {
  games,
  isGame,
  roomCodeSchema,
} from "@byaidan/platform/contracts";
import ByAidan from "../components/ui/ByAidan.vue";
import AmbientBackground from "../components/ui/AmbientBackground.vue";
import GameBoard from "../components/board/GameBoard.vue";
import { arena, pieces } from "./color-preview";
import LegalView from "../views/LegalView.vue";
import { getLegalPage } from "../services/legal";
import AccountMenu from "../components/ui/AccountMenu.vue";

const legal = getLegalPage(location.pathname);
const player = ref<{ name: string; username: string } | null>(null);
const watching = ref(location.hash === "#watch");
const code = ref("");
function syncTab() {
  watching.value = location.hash === "#watch";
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
  if (legal || watching.value) return;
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
    <header>
      <a href="/" class="brand"><ByAidan /></a>
      <AccountMenu v-model="player">
        <a :href="legal ? '/' : '#games'" :aria-current="!legal && !watching ? 'page' : undefined">Games</a>
        <a :href="legal ? '/#watch' : '#watch'" data-testid="watch-tab"
          :aria-current="!legal && watching ? 'page' : undefined">Watch</a>
      </AccountMenu>
    </header>
    <LegalView v-if="legal" :page="legal" />
    <Transition v-else :name="watching ? 'forward' : 'back'" mode="out-in">
    <main :key="String(watching)" :class="{ watching }">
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
        >
          <div class="art" aria-hidden="true">
            <GameBoard thumbnail :arena="arena" :pieces="pieces" inert />
          </div>
          <div class="caption">
            <small>{{ game.seats }}</small>
            <h2>{{ game.title }} <span aria-hidden="true">&gt;</span></h2>
            <p>{{ game.description }}</p>
          </div>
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
            <h2>The Hidden Stock Game</h2>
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
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 72px;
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
@media (max-width: 590px) {
  header { flex-direction: column; gap: 0; padding-top: 18px; }
  header :deep(.account-nav) { width: 100%; justify-content: space-between; gap: 4px; }
}
@media (prefers-reduced-motion: no-preference) {
  .forward-enter-active, .forward-leave-active,
  .back-enter-active, .back-leave-active {
    transition: opacity 150ms, transform 150ms;
  }
  .forward-enter-from, .back-leave-to { opacity: 0; transform: translateX(6%); }
  .forward-leave-to, .back-enter-from { opacity: 0; transform: translateX(-6%); }
}
.brand {
  display: flex;
  align-items: center;
  gap: 18px;
  font-size: 1.25rem;
  text-decoration: none;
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
  height: clamp(150px, 26vw, 248px);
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
.stock .art { background: #2c2c2c; }
.stock svg { height: 82%; max-width: 90%; }
.stock small { color: #c0c0c0; }
.stock h2 { color: #a5a5a5; }
.caption {
  padding: 24px;
}

h2 {
  display: flex;
  justify-content: space-between;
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

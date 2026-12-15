<script setup lang="ts">
import { basePalette } from "@byaidan/sdk/visuals";
import PlayerToken from "../lobby/PlayerToken.vue";
import GameInvites from "./GameInvites.vue";
import Friends from "./Friends.vue";
import { request as accountRequest } from "./accountRequest";
import PlayerStats from "./PlayerStats.vue";
import type { GameId } from "@byaidan/sdk/contracts";
import { onMounted, ref } from "vue";

const props = defineProps<{ game?: GameId; lobby?: string; legal?: boolean }>();
type Mode =
  | "Friends"
  | "Sign in"
  | "Sign up"
  | "Choose your name"
  | "Forgot password"
  | "Reset password"
  | "Account";
const player = defineModel<{ name: string; username: string; icon?: string | null } | null>({
  required: true,
});
const dialog = ref<HTMLDialogElement>();
const methods = ref<{ email: boolean; google: boolean }>();
const mode = ref<Mode>("Sign in");
const email = ref("");
const password = ref("");
const username = ref("");
const name = ref("");
const accepted = ref(false);
const pending = ref(false);
const message = ref("");
const query = new URLSearchParams(location.search);
const token = query.get("token");
const callbackURL =
  location.origin +
  location.pathname +
  (query.has("signup") ? "?signup=" + encodeURIComponent(query.get("signup")!) + "#friends" :
   query.has("room") ? "?room=" + encodeURIComponent(query.get("room")!) : "");

function show(next: Mode) {
  message.value = password.value = "";
  accepted.value = false;
  mode.value = next;
  dialog.value?.showModal();
}

function request(path: string, data?: object) {
  return accountRequest(path, data, accepted.value);
}

async function selectIcon(icon: string) {
  if (!player.value || pending.value || player.value.icon === icon) return;
  pending.value = true;
  message.value = "";
  try {
    const result = await request("profile/icon", { icon });
    if (player.value) player.value = { ...player.value, icon: result.icon };
  } catch {
    message.value = "Could not save your icon. Try again.";
  } finally {
    pending.value = false;
  }
}

function openStats() {
  dialog.value?.close();
  location.assign(props.legal ? "/#stats" : "#stats");
}

function openFriends() {
  if (!player.value) {
    show("Sign in");
    message.value = "Sign in to manage friends.";
  } else if (props.game) show("Friends");
  else {
    dialog.value?.close();
    location.assign("/#friends");
  }
}

async function refresh() {
  const result = await request("profile");
  player.value = result.player;
  methods.value = result.methods;
  if (result.signedIn && !result.player) show("Choose your name");
  else if (!result.signedIn && query.has("signup")) {
    query.delete("signup");
    show("Sign up");
  } else dialog.value?.close();
}

onMounted(async () => {
  try {
    await refresh();
    if (query.has("reset") || query.has("error")) {
      history.replaceState(null, "", callbackURL);
      if (token) show("Reset password");
      else {
        show("Sign in");
        message.value = "This link or sign-in failed. Please try again.";
      }
    }
  } catch {
    message.value = "Could not load accounts. Try refreshing.";
  }
});

async function submit(provider?: "google") {
  if (pending.value) return;
  pending.value = true;
  message.value = "";
  try {
    if (provider) {
      const result = await request("auth/sign-in/social", {
        provider,
        callbackURL,
        disableRedirect: true,
      });
      location.assign(result.url);
    } else if (mode.value === "Choose your name") {
      player.value = await request("profile", {
        name: name.value,
        username: username.value,
        accepted: accepted.value,
      });
      dialog.value?.close();
    } else if (mode.value === "Account") {
      await request("auth/sign-out", {});
      await refresh();
    } else if (mode.value === "Forgot password") {
      await request("auth/request-password-reset", {
        email: email.value,
        redirectTo: location.origin + "/?reset=1",
      });
      message.value =
        "If the account exists, check your email for a reset link.";
    } else if (mode.value === "Reset password") {
      await request("auth/reset-password", {
        token,
        newPassword: password.value,
      });
      show("Sign in");
      message.value = "Password updated. Sign in to continue.";
    } else {
      const signup = mode.value === "Sign up";
      await request(signup ? "auth/sign-up/email" : "auth/sign-in/email", {
        ...(signup && { name: "Player" }),
        email: email.value,
        password: password.value,
        callbackURL,
      });
      if (signup) {
        show("Sign in");
        message.value =
          "Check your email to verify your account and choose your name.";
      } else await refresh();
    }
    password.value = "";
  } catch (error) {
    message.value =
      error instanceof Error ? error.message : "Please try again.";
  } finally {
    pending.value = false;
  }
}
</script>
<template>
  <nav class="account-nav" :class="{ internal: game }" aria-label="Main navigation">
    <slot />
    <button v-if="game" @click="openFriends()">{{ lobby ? "Invite friends" : "Friends" }}</button>
    <slot name="pages" />
    <button class="account-link" @click="show(player ? 'Account' : 'Sign in')">
      <PlayerToken v-if="player" :seat="0" :icon="player.icon" />
      <span class="nickname">{{ player?.name ?? "Sign in" }}</span>
    </button>
  </nav>
  <GameInvites v-if="player && !lobby" :key="player.username" />
  <dialog
    ref="dialog"
    :class="{ expanded: mode === 'Account' || mode === 'Friends' }"
    aria-labelledby="account-title"
    @cancel="mode === 'Choose your name' && $event.preventDefault()"
  >
    <div class="stack" :class="{ 'friend-layout': mode === 'Friends' }">
      <header>
        <h2 id="account-title">{{ mode === "Account" ? "Profile" : mode }}</h2>
        <button
          v-if="mode !== 'Choose your name'"
          aria-label="Close"
          @click="dialog?.close()"
        >
          X
        </button>
      </header>
      <template v-if="mode === 'Account'">
        <div class="identity">
          <PlayerToken :seat="0" :icon="player?.icon" />
          <p>{{ player?.name }}<span class="handle">@{{ player?.username }}</span></p>
        </div>
        <PlayerStats v-if="player" compact :game="game" :username="player.username" />
        <span class="small muted">Choose your icon</span>
        <div role="group" aria-label="Choose your icon" class="icons">
          <button v-for="token in basePalette" :key="token.id"
            :aria-label="'Token ' + token.label" :aria-pressed="player?.icon === token.id"
            :disabled="pending" @click="selectIcon(token.id)">
            <PlayerToken :seat="0" :icon="token.id" />
          </button>
        </div>
        <button class="button primary" :disabled="pending" @click="openFriends()">Friends</button>
        <button class="button" :disabled="pending" @click="openStats()">My stats</button>
        <button class="button" :disabled="pending" @click="submit()">
          Sign out
        </button>
      </template>
      <template v-else-if="mode === 'Friends'">
        <Friends v-if="player" :username="player.username" :lobby="lobby" :request="request" />
        <button @click="show('Account')">Back to profile</button>
      </template>
      <template
        v-else-if="
          methods &&
          (methods.email ||
            methods.google ||
            mode === 'Choose your name')
        "
      >
        <template
          v-if="
            mode === 'Sign up' ||
            mode === 'Sign in' ||
            mode === 'Choose your name'
          "
        >
          <p class="muted" v-if="mode === 'Choose your name'">
            Players and viewers see both names. Choose a nickname you can share.
          </p>
          <label
            v-if="mode !== 'Sign in' || methods.google"
            class="consent"
          >
            <input v-model="accepted" type="checkbox" />
            <span
              >I agree to the <a href="/terms" target="_blank">terms</a> and
              have read the <a href="/privacy" target="_blank">privacy policy</a
              >{{ mode === "Sign in" ? " for Google sign-in" : "" }}.</span
            >
          </label>
          <template v-if="mode !== 'Choose your name'">
            <button
              v-if="methods.google"
              class="button"
              :disabled="pending || !accepted"
              @click="submit('google')"
            >
              Continue with Google
            </button>
          </template>
        </template>
        <form
          v-if="methods.email || mode === 'Choose your name'"
          class="stack"
          @submit.prevent="submit()"
        >
          <template v-if="mode === 'Choose your name'">
            <label
              >Nickname<input
                v-model.trim="name"
                required
                maxlength="24"
                autocomplete="nickname"
            /></label>
            <label
              >Username<input
                v-model.trim="username"
                required
                pattern="[a-zA-Z0-9_]{3,20}"
                autocomplete="username"
            /></label>
            <p class="muted">3?20 letters, numbers or underscores</p>
          </template>
          <template v-else>
            <label v-if="mode !== 'Reset password'"
              >Email<input
                v-model.trim="email"
                type="email"
                autocomplete="email"
                required
            /></label>
            <label v-if="mode !== 'Forgot password'"
              >Password<input
                v-model="password"
                type="password"
                minlength="8"
                maxlength="128"
                :autocomplete="
                  mode === 'Sign in' ? 'current-password' : 'new-password'
                "
                required
            /></label>
          </template>
          <button
            class="button primary"
            :disabled="
              pending ||
              (!accepted && ['Sign up', 'Choose your name'].includes(mode))
            "
          >
            {{
              mode === "Choose your name"
                ? "Save profile"
                : mode === "Forgot password"
                  ? "Send reset link"
                  : mode
            }}
          </button>
        </form>
        <button
          v-if="mode === 'Choose your name'"
          :disabled="pending"
          @click="
            show('Account');
            submit();
          "
        >
          Sign out
        </button>
        <template v-else-if="methods.email">
          <button v-if="mode === 'Sign in'" @click="show('Forgot password')">
            Forgot password?
          </button>
          <button @click="show(mode === 'Sign in' ? 'Sign up' : 'Sign in')">
            {{ mode === "Sign in" ? "Create an account" : "Back to sign in" }}
          </button>
        </template>
      </template>
      <p v-else>Accounts are unavailable. You can still play as a guest.</p>
      <p role="status" v-if="message">{{ message }}</p>
    </div>
  </dialog>
</template>
<style scoped>
.friend-layout {
  height: min(550px, calc(100dvh - 112px));
  grid-template-rows: auto auto minmax(0, 1fr) auto;
  grid-template-columns: minmax(0, 1fr);
}
@media (max-height: 480px) {
  .friend-layout { gap: 6px; height: calc(100dvh - 90px); }
}
dialog.expanded { width: min(94vw, 540px); }
.identity { display: flex; align-items: center; gap: 14px; }
.identity p { font-size: 1.3rem; overflow-wrap: anywhere; }
.identity .handle { display: block; font-size: 0.82rem; margin: 0; }
.account-nav {
  display: flex;
  align-items: center;
  gap: clamp(12px, 2.6vw, 32px);
  font-size: clamp(0.72rem, 1.4vw, 0.92rem);
}
.account-nav button,
.account-nav :slotted(a) {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: none;
  border: 0;
  position: relative;
  padding: 0;
  min-height: 52px;
  color: #c4c4c4;
  text-decoration: none;
  white-space: nowrap;
}
.account-nav button:hover,
.account-nav :slotted(a:hover),
.account-nav :slotted(a[aria-current]) {
  color: white;
}
.account-nav button:hover::after,
.account-nav :slotted(a:hover)::after,
.account-nav :slotted(a[aria-current])::after {
  content: "";
  position: absolute;
  inset: calc(50% + 0.76em) 0 auto;
  height: 2px;
  background: var(--cyan);
}
.account-nav .account-link { color: var(--cyan); min-width: 0; max-width: min(24vw, 200px); }
.nickname { overflow: hidden; text-overflow: ellipsis; }
.account-link .player-token { flex-shrink: 0; }
.account-nav .player-token { width: 24px; height: 24px; }
@media (max-width: 490px) {
  .account-nav { flex-wrap: wrap; row-gap: 0; }
  .account-nav:not(.internal) { font-size: clamp(.61rem, 2.65vw, .75rem); }
  .account-nav:not(.internal) .account-link { max-width: 19vw; gap: 3px; }
}
@media (max-width: 370px) {
  .account-nav { font-size: 0.65rem; }
  .account-nav .account-link { gap: 4px; }
}
.icons {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 4px;
}
.icons button {
  display: grid;
  place-items: center;
  padding: 0;
  border-radius: 8px;
}
.icons button:hover { background: #414141; }
.icons button[aria-pressed="true"] { outline: 2px solid white; }
@media (max-width: 445px) {
  .icons { grid-template-columns: repeat(4, 1fr); }
}
dialog button {
  min-height: 44px;
}
dialog {
  margin: auto;
  width: min(92vw, 400px);
  padding: 24px;
  color: #fff;
  border: 0;
  background: #202020f5;
  border-radius: 16px;
  font-family: var(--font-display);
}
dialog::backdrop {
  background: #080808bf;
}
header,
.consent {
  display: flex;
  align-items: center;
  gap: 12px;
}
header {
  justify-content: space-between;
}
.consent {
  font-size: 0.85rem;
  line-height: 1.5;
}
.consent input[type="checkbox"] {
  width: 20px;
  height: 20px;
  min-height: 0;
  flex: none;
}
dialog button:not(.button),
dialog a {
  color: #61dafa;
  font: inherit;
  background: none;
  border: none;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>

<script setup lang="ts">
import Friends from "./Friends.vue";
import { games, termsVersion, type GameId } from "@byaidan/platform/contracts";
import { computed, onMounted, ref } from "vue";

const props = defineProps<{ game?: GameId }>();
type Result = { game: GameId; played: number; wins: number };
const results = ref<Result[]>();
const summaries = computed(() => {
  const ids = props.game ? [props.game] : Object.keys(games) as GameId[];
  const rows: { title: string; played: number; wins: number }[] = ids.map(id => {
    const row = results.value?.find(result => result.game === id);
    return { title: games[id].title, played: row?.played ?? 0, wins: row?.wins ?? 0 };
  });
  if (!props.game) rows.unshift({
    title: "All games",
    played: rows.reduce((sum, row) => sum + row.played, 0),
    wins: rows.reduce((sum, row) => sum + row.wins, 0),
  });
  return rows;
});

async function showStats() {
  show("Stats");
  results.value = undefined;
  try {
    results.value = await request("profile/stats" + (props.game ? "?game=" + props.game : ""));
  } catch {
    if (mode.value === "Stats") message.value = "Could not load stats. Please try again.";
  }
}

type Mode =
  | "Friends"
  | "Stats"
  | "Sign in"
  | "Sign up"
  | "Choose your name"
  | "Forgot password"
  | "Reset password"
  | "Account";
const player = defineModel<{ name: string; username: string } | null>({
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
  (query.has("room") ? "?room=" + encodeURIComponent(query.get("room")!) : "");

function show(next: Mode) {
  message.value = password.value = "";
  accepted.value = false;
  mode.value = next;
  dialog.value?.showModal();
}

async function request(path: string, data?: object) {
  const response = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accepted.value && { "x-accept-terms": termsVersion }),
          },
          body: JSON.stringify(data),
        }
      : {},
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.message || result.error || "Please try again.");
  return result;
}

async function refresh() {
  const result = await request("profile");
  player.value = result.player;
  methods.value = result.methods;
  if (result.signedIn && !result.player) show("Choose your name");
  else dialog.value?.close();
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
  <button class="account-link" @click="show(player ? 'Account' : 'Sign in')">
    {{ player ? "Account" : "Sign in" }}
  </button>
  <dialog
    ref="dialog"
    aria-labelledby="account-title"
    @cancel="mode === 'Choose your name' && $event.preventDefault()"
  >
    <div class="stack">
      <header>
        <h2 id="account-title">{{ mode }}</h2>
        <button
          v-if="mode !== 'Choose your name'"
          aria-label="Close"
          @click="dialog?.close()"
        >
          X
        </button>
      </header>
      <template v-if="mode === 'Account'">
        <p>
          {{ player?.name }}<span class="handle">@{{ player?.username }}</span>
        </p>
        <button class="button primary" :disabled="pending" @click="show('Friends')">Friends</button>
        <button class="button" :disabled="pending" @click="showStats">My stats</button>
        <button class="button" :disabled="pending" @click="submit()">
          Sign out
        </button>
      </template>
      <template v-else-if="mode === 'Friends'">
        <Friends :request="request" />
        <button @click="show('Account')">Back to account</button>
      </template>
      <template v-else-if="mode === 'Stats'">
        <template v-if="results">
          <p class="muted">Online rounds played as @{{ player?.username }}</p>
          <section v-for="row in summaries" :key="row.title" class="stats">
            <h3>{{ row.title }}</h3>
            <dl>
              <div><dt>Played</dt><dd>{{ row.played }}</dd></div>
              <div><dt>Wins</dt><dd>{{ row.wins }}</dd></div>
              <div><dt>Losses</dt><dd>{{ row.played - row.wins }}</dd></div>
              <div><dt>Win rate</dt><dd>{{ row.played ? Math.round(100 * row.wins / row.played) + "%" : "?" }}</dd></div>
            </dl>
          </section>
          <p v-if="!summaries[0]?.played">Finish an online round to see your first result.</p>
        </template>
        <button v-else-if="message" @click="showStats">Retry</button>
        <p v-else role="status">Loading stats?</p>
        <button @click="show('Account')">Back to account</button>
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
.stats {
  background: #141414;
  padding: 16px;
  border-radius: 10px;
}
.stats h3 { color: var(--cyan); }
.stats dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin: 16px 0 0;
}
.stats dt { color: var(--muted); font-size: 0.8rem; }
.stats dd { margin: 6px 0 0; font-size: 1.35rem; }
.account-link {
  position: absolute;
  right: 0;
  top: 0;
  min-height: 44px;
}
dialog button {
  min-height: 44px;
}
dialog {
  margin: auto;
  width: min(92vw, 400px);
  padding: 24px;
  background: #202020;
  color: #fff;
  border: 3px solid #484848;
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
button:not(.button),
a {
  color: #61dafa;
  font: inherit;
  background: none;
  border: none;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>

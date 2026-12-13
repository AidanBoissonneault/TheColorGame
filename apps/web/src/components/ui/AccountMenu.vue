<script setup lang="ts">
import { termsVersion } from "@byaidan/platform/contracts";
import { onMounted, ref } from "vue";

type Mode =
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
        <button class="button" :disabled="pending" @click="submit()">
          Sign out
        </button>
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

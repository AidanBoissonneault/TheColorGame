<script setup lang="ts">
import PlayerToken from "../lobby/PlayerToken.vue";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";

import { games, type GameId } from "@byaidan/sdk/contracts";

type Contact = {
  online?: boolean;
  lastSeen?: number;
  code?: string;
  game?: GameId;
  phase?: string;
  stats?: { game: GameId; played: number; wins: number }[];
  name: string;
  icon?: string;
  username: string;
  status: "received" | "sent" | "friends" | "none";
};
const props = defineProps<{ username: string; lobby?: string; request: (path: string, data?: object) => Promise<Contact[]> }>();
const sections = { friends: "My friends", add: "Add friend", sent: "Sent" };
type Section = keyof typeof sections;
const inviter = new URLSearchParams(location.search).get("signup") ?? "";
const referred = /^[a-z0-9_]{3,20}$/i.test(inviter) && inviter !== props.username;
const section = ref<Section>(referred ? "add" : "friends");
const contacts = ref<Contact[]>([]);
const selected = ref("");
const friend = computed(() => friends.value.find(row => row.username === selected.value));
const totals = computed(() => (friend.value?.stats ?? []).reduce((sum, row) => ({
  played: sum.played + row.played, wins: sum.wins + row.wins,
}), { played: 0, wins: 0 }));
function elapsed(row: Contact) {
  if (row.online) return "Online now";
  if (!row.lastSeen) return "Unknown";
  const minutes = Math.max(0, Math.floor((Date.now() - row.lastSeen) / 60000));
  if (!minutes) return "Just now";
  if (minutes < 60) return minutes + "m ago";
  if (minutes < 1440) return Math.floor(minutes / 60) + "h ago";
  return Math.floor(minutes / 1440) + "d ago";
}
function join(row: Contact) {
  return "/" + row.game + (row.phase === "lobby" ? "?room=" : "?watch=") + row.code;
}
const received = computed(() => contacts.value.filter(row => row.status === "received"));
const sent = computed(() => contacts.value.filter(row => row.status === "sent"));
const friends = computed(() => contacts.value.filter(row => row.status === "friends"));
const actions = {
  received: { accept: "Accept", decline: "Decline" },
  sent: { cancel: "Cancel" },
  friends: {},
  none: { request: "Send request" },
};
const query = ref(referred ? inviter : "");
const search = ref("");
const rows = ref<Contact[]>([]);
const pending = ref(false);
const message = ref("");
const groups = computed(() => {
  if (section.value === "add") return search.value ? [{ title: "Search results", members: rows.value }] : [];
  if (section.value === "sent") return [{ title: "Sent requests", members: sent.value }];
  return [
    ...(received.value.length ? [{ title: "Incoming requests", members: received.value }] : []),
    { title: "My friends", members: friends.value },
  ];
});
const empty = computed(() => ({
  friends: "No friends yet. Use Add friend to find a player.",
  sent: "No pending sent requests.",
  add: "No players found.",
})[section.value]);

const signupLink = location.origin + "/?signup=" + encodeURIComponent(props.username) + "#friends";
const copyState = ref("");
async function copySignup() {
  try {
    await navigator.clipboard.writeText(signupLink);
    copyState.value = "Copied!";
  } catch {
    copyState.value = "manual";
  }
}
const invited = ref(new Set<string>());
async function invite(username: string) {
  pending.value = true;
  message.value = "";
  try {
    await props.request("friends/invites", { code: props.lobby, username });
    invited.value.add(username);
  } catch (error) {
    message.value = error instanceof Error ? error.message : "Could not send invite.";
  } finally {
    pending.value = false;
  }
}
const searching = ref(false);
const revision = ref(0);
const term = computed(() => query.value.trim().replace(/^@/, ""));
watch([term, section, revision], ([value, tab], _, cleanup) => {
  search.value = "";
  rows.value = [];
  searching.value = false;
  message.value = "";
  if (tab !== "add" || !/^[a-z0-9_]{3,20}$/i.test(value)) return;
  searching.value = true;
  let current = true;
  const timeout = window.setTimeout(async () => {
    try {
      const results = await props.request("friends?q=" + encodeURIComponent(value));
      if (!current) return;
      rows.value = results;
      search.value = value;
    } catch (error) {
      if (current) message.value = error instanceof Error ? error.message : "Please try again.";
    } finally {
      if (current) searching.value = false;
    }
  }, 280);
  cleanup(() => {
    current = false;
    clearTimeout(timeout);
  });
}, { immediate: true });

async function load(change?: { username: string; action: string }) {
  if (pending.value) return;
  pending.value = true;
  message.value = "";
  try {
    if (change) await props.request("friends", change);
    contacts.value = await props.request("friends");
    if (change?.action === "remove") selected.value = "";
    if (change) revision.value++;
  } catch (error) {
    message.value = error instanceof Error ? error.message : "Please try again.";
  } finally {
    pending.value = false;
  }
}
function select(next: Section) {
  section.value = next;
  message.value = "";
  if (next !== "add") void load();
}
let timer: number;
onMounted(() => {
  void load();
  timer = window.setInterval(async () => {
    if (document.hidden || pending.value || (section.value !== "friends" && !friend.value)) return;
    const previous = contacts.value;
    try {
      const next = await props.request("friends");
      if (!pending.value && previous === contacts.value) contacts.value = next;
    } catch { /* Retry on the next refresh. */ }
  }, 15000);
});
onUnmounted(() => clearInterval(timer));
</script>
<template>
  <template v-if="friend">
    <button class="button friend-back" @click="selected = ''">Back to friends</button>
    <section class="profile stack">
      <div class="person">
        <span class="avatar"><PlayerToken :icon="friend.icon" :seat="0" /><i :class="{ online: friend.online }" /></span>
        <h2>{{ friend.name }} <span class="handle">@{{ friend.username }}</span></h2>
      </div>
      <p>Last played &middot; {{ elapsed(friend) }}</p>
      <a v-if="!lobby && friend.online && friend.code && friend.game" class="button primary" :href="join(friend)">
        Join {{ games[friend.game].title }}
      </a>
      <button v-if="lobby && friend.code !== lobby" class="button primary"
        :disabled="pending || invited.has(friend.username)" @click="invite(friend.username)">
        {{ invited.has(friend.username) ? 'Invited' : 'Invite to game' }}
      </button>
      <h3>Online stats</h3>
      <dl>
        <div><dt>Played</dt><dd>{{ totals.played }}</dd></div>
        <div><dt>Wins</dt><dd>{{ totals.wins }}</dd></div>
        <div><dt>Win rate</dt><dd>{{ totals.played ? Math.round(100 * totals.wins / totals.played) : 0 }}%</dd></div>
      </dl>
      <p v-if="message" role="alert">{{ message }}</p>
      <button class="button remove" :disabled="pending"
        @click="load({ username: friend.username, action: 'remove' })">Remove friend</button>
    </section>
  </template>
  <template v-else>
  <nav aria-label="Friend sections">
    <button v-for="(label, key) in sections" :key="key" :aria-pressed="section === key"
      :disabled="pending" @click="select(key)">
      {{ label }}<span v-if="key === 'friends' && received.length"> ({{ received.length }})</span>
      <span v-if="key === 'sent' && sent.length"> ({{ sent.length }})</span>
    </button>
  </nav>
  <div :key="section" class="friend-content stack">
    <template v-if="section === 'add'">
      <label>Find a player
        <input v-model="query" placeholder="Username" autocomplete="off" maxlength="21" />
      </label>
      <p v-if="!search && !searching" class="muted small">Enter 3 to 20 letters, digits or underscores.</p>
      <button class="button secondary" @click="copySignup">
        {{ copyState === 'Copied!' ? 'Signup link copied' : 'Copy signup invite link' }}
      </button>
      <input v-if="copyState === 'manual'" aria-label="Signup invite link" readonly :value="signupLink" @focus="($event.target as HTMLInputElement).select()" />
    </template>
    <p v-if="section === 'add'" class="muted small">Friends can see your room code and join or watch your online games.</p>
    <p v-if="message" role="alert">{{ message }}</p>
    <p v-else-if="pending || searching" role="status">Loading...</p>
    <section v-for="group in groups" :key="group.title">
      <h3>{{ group.title }}</h3>
      <p class="muted" v-if="!pending && !message && !group.members.length">{{ empty }}</p>
      <div class="contact" v-for="row in group.members" :key="row.username">
        <template v-if="row.status === 'friends'">
          <button class="card" @click="selected = row.username">
            <span class="avatar">
              <PlayerToken :icon="row.icon" :seat="0" />
              <i :class="{ online: row.online }" role="img" :aria-label="row.online ? 'Online' : 'Offline'" />
            </span>
            <span class="name">{{ row.name }}<span class="handle">@{{ row.username }}</span></span>
            <span class="activity"><small>Last played</small>{{ elapsed(row) }}</span>
          </button>
          <button v-if="lobby && row.code !== lobby" class="button primary"
            :disabled="pending || invited.has(row.username)" @click="invite(row.username)">
            {{ invited.has(row.username) ? 'Invited' : 'Invite' }}
          </button>
          <a v-else-if="!lobby && row.online && row.code && row.game" class="button primary" :href="join(row)">Join</a>
        </template>
        <template v-else>
        <div class="person">
          <PlayerToken :icon="row.icon" :seat="0" />
          <p>{{ row.name }} <span class="handle">@{{ row.username }}</span></p>
        </div>
        <span v-if="section === 'add' && row.status !== 'none'" class="small muted">
          {{ row.status === "sent" ? "Request sent" : "Incoming request" }}
        </span>
        <div class="contact-actions">
          <button v-for="(label, action) in actions[row.status]" :key="action"
          class="button" :disabled="pending" @click="load({ username: row.username, action: String(action) })">{{ label }}</button>
        </div>
        </template>
      </div>
    </section>
    <button v-if="message" class="button" @click="section === 'add' ? revision++ : load()">Retry</button>
  </div>
  </template>
</template>
<style scoped>
.contact:has(.card), .profile { background: #202020; border: 0; padding: 14px; border-radius: 10px; margin-bottom: 10px; }
.contact:has(.card:hover) { outline: 1px solid var(--cyan); }
.card { display: flex; align-items: center; flex: 1; gap: 12px; color: inherit; background: transparent; border: none; text-align: left; padding: 0; min-width: 0; cursor: pointer; }
.avatar { position: relative; display: inline-flex; flex: none; }
.avatar .player-token { width: 40px; height: 40px; }
.avatar i { position: absolute; bottom: -2px; right: -2px; width: 14px; height: 14px; border: 2px solid #202020; border-radius: 50%; background: #929292; }
.avatar i.online { background: #43e580; }
.name, h2 { overflow-wrap: anywhere; font-size: 1.1rem; }
.handle, .activity small { display: block; color: #bbb; font-size: .78rem; margin: 4px 0; }
.activity { margin-left: auto; text-align: right; flex: none; }
.profile { overflow-y: auto; align-content: start; padding: 22px; }
.friend-back.button {
  display: flex;
  width: fit-content;
  margin: 0 0 12px;
  justify-self: start;
  position: static;
  align-self: start;
  min-height: 44px;
}
@media (prefers-reduced-motion: no-preference) {
  .profile, .friend-content, .friend-back, nav, .contact { animation: reveal 180ms ease-out; }
  nav button, .card { transition: background-color 160ms, color 160ms, opacity 160ms; }
}
@keyframes reveal { from { opacity: 0; transform: translateY(6px); } }
.profile h3 { margin: 16px 0 0; }
dl { display: flex; justify-content: space-around; background: #141414; padding: 18px 0; text-align: center; margin: 0; }
dt { color: #bbb; font-size: .8rem; }
dd { margin: 8px 0 0; font-size: 1.4rem; }
.remove { margin-top: 24px; color: #ff9292; }
@media (max-width: 520px) {
  .card { flex-basis: 100%; }
  .contact a { width: 100%; }
}
.friend-content {
  overflow-y: auto;
  overscroll-behavior: contain;
  align-content: start;
  grid-template-columns: minmax(0, 1fr);
  padding: 4px 6px 12px;
}
nav { display: grid; grid-template-columns: 1fr 1fr 0.7fr; gap: 6px; }
nav button {
  color: #ccc;
  background: #151515;
  border: none;
  border-radius: 6px;
  font-size: clamp(0.7rem, 2.5vw, 0.9rem);
  padding: 6px 3px;
  min-height: 44px;
}
nav button[aria-pressed="true"] { background: var(--cyan); color: #101719; }
nav button:hover { outline: 1px solid var(--cyan); }
h3 { margin: 4px 0 10px; color: var(--cyan); font-size: 0.95rem; }
.contact {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  padding: 14px 0 20px;
  border-bottom: 2px solid #414141;
}
.person { display: flex; flex: 1 1 140px; gap: 10px; align-items: center; min-width: 0; }
.person p { overflow-wrap: anywhere; }
.person .handle { display: block; margin: 0; }
.contact-actions { display: flex; flex-wrap: wrap; gap: 12px; }
.contact button { min-height: 44px; font-size: 0.8rem; }
</style>

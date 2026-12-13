<script setup lang="ts">
import PlayerToken from "../lobby/PlayerToken.vue";
import { computed, onMounted, ref } from "vue";

type Contact = {
  name: string;
  icon?: string;
  username: string;
  status: "received" | "sent" | "friends" | "none";
};
const props = defineProps<{ request: (path: string, data?: object) => Promise<Contact[]> }>();
const sections = { friends: "My friends", add: "Add friend", sent: "Sent" };
type Section = keyof typeof sections;
const section = ref<Section>("friends");
const contacts = ref<Contact[]>([]);
const received = computed(() => contacts.value.filter(row => row.status === "received"));
const sent = computed(() => contacts.value.filter(row => row.status === "sent"));
const friends = computed(() => contacts.value.filter(row => row.status === "friends"));
const actions = {
  received: { accept: "Accept", decline: "Decline" },
  sent: { cancel: "Cancel" },
  friends: { remove: "Remove" },
  none: { request: "Send request" },
};
const query = ref("");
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

async function load(term = "", change?: { username: string; action: string }) {
  if (pending.value) return;
  pending.value = true;
  message.value = "";
  try {
    if (change) await props.request("friends", change);
    if (!term || change) contacts.value = await props.request("friends");
    if (term) {
      rows.value = await props.request("friends?q=" + encodeURIComponent(term));
      search.value = term;
    }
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
  else if (search.value) void load(search.value);
}
onMounted(() => load());
</script>
<template>
  <nav aria-label="Friend sections">
    <button v-for="(label, key) in sections" :key="key" :aria-pressed="section === key"
      :disabled="pending" @click="select(key)">
      {{ label }}<span v-if="key === 'friends' && received.length"> ({{ received.length }})</span>
      <span v-if="key === 'sent' && sent.length"> ({{ sent.length }})</span>
    </button>
  </nav>
  <div :key="section" class="friend-content stack">
    <form v-if="section === 'add'" class="stack" @submit.prevent="load(query.trim().replace(/^@/, ''))">
      <label>Find a player
        <input v-model="query" placeholder="Username" required pattern="@?[a-zA-Z0-9_]{3,20}" title="Enter 3 to 20 letters, digits or underscores" />
      </label>
      <button class="button primary" :disabled="pending">Search</button>
    </form>
    <p v-if="section === 'add'" class="muted small">Friends can see your room code and join or watch your online games.</p>
    <p v-if="message" role="alert">{{ message }}</p>
    <p v-else-if="pending" role="status">Loading...</p>
    <section v-for="group in groups" :key="group.title">
      <h3>{{ group.title }}</h3>
      <p class="muted" v-if="!pending && !message && !group.members.length">{{ empty }}</p>
      <div class="contact" v-for="row in group.members" :key="row.username">
        <div class="person">
          <PlayerToken :icon="row.icon" :seat="0" />
          <p>{{ row.name }} <span class="handle">@{{ row.username }}</span></p>
        </div>
        <span v-if="section === 'add' && row.status !== 'none'" class="small muted">
          {{ row.status === "sent" ? "Request sent" : row.status === "friends" ? "Friends" : "Incoming request" }}
        </span>
        <div class="contact-actions">
          <button v-for="(label, action) in actions[row.status]" :key="action"
          class="button" :disabled="pending" @click="load(section === 'add' ? search : '', { username: row.username, action: String(action) })">{{ label }}</button>
        </div>
      </div>
    </section>
    <button v-if="message" class="button" @click="load(section === 'add' ? query.trim().replace(/^@/, '') : '')">Retry</button>
  </div>
</template>
<style scoped>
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

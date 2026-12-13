<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

type Contact = {
  name: string;
  username: string;
  status: "received" | "sent" | "friends" | "none";
};
const props = defineProps<{ request: (path: string, data?: object) => Promise<Contact[]> }>();
const labels = { received: "Requests", friends: "My friends", sent: "Sent", none: "Players" };
const actions = {
  received: { accept: "Accept", decline: "Decline" },
  sent: { cancel: "Cancel" },
  friends: { remove: "Remove" },
  none: { request: "Add friend" },
};
const query = ref("");
const search = ref("");
const rows = ref<Contact[]>([]);
const pending = ref(false);
const message = ref("");
const groups = computed(() => Object.entries(labels).map(([status, title]) => ({
  title, members: rows.value.filter(row => row.status === status),
})).filter(group => group.members.length));

async function load(term = "", change?: { username: string; action: string }) {
  if (pending.value) return;
  pending.value = true;
  message.value = "";
  try {
    if (change) await props.request("friends", change);
    rows.value = await props.request("friends" + (term ? "?q=" + encodeURIComponent(term) : ""));
    search.value = term;
    if (!term) query.value = "";
  } catch (error) {
    message.value = error instanceof Error ? error.message : "Please try again.";
  } finally {
    pending.value = false;
  }
}
onMounted(() => load());
</script>
<template>
  <form class="stack" @submit.prevent="load(query.trim().replace(/^@/, ''))">
    <label>Find a player
      <input v-model="query" placeholder="Username" required pattern="@?[a-zA-Z0-9_]{3,20}" title="Enter 3 to 20 letters, digits or underscores" />
    </label>
    <button class="button primary" :disabled="pending">Search</button>
  </form>
  <p class="muted small">Friends can see your room code and join or watch your online games.</p>
  <p v-if="message" role="alert">{{ message }}</p>
  <p v-else-if="pending" role="status">Loading?</p>
  <p v-else-if="!rows.length">{{ search ? "No players found." : "Search by username to add your first friend." }}</p>
  <section v-for="group in groups" :key="group.title">
    <h3>{{ group.title }}</h3>
    <div class="contact" v-for="row in group.members" :key="row.username">
      <p>{{ row.name }} <span class="handle">@{{ row.username }}</span></p>
      <button v-for="(label, action) in actions[row.status]" :key="action"
        class="button" :disabled="pending" @click="load(search, { username: row.username, action: String(action) })">{{ label }}</button>
    </div>
  </section>
  <button class="button" :disabled="pending" @click="load()">{{ search ? "Back to friends" : "Refresh friends" }}</button>
</template>
<style scoped>
h3 { color: var(--cyan); }
.contact {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 0;
  border-bottom: 2px solid #414141;
}
.contact p { flex: 1 0 100%; overflow-wrap: anywhere; }
.contact button { min-height: 44px; font-size: 0.8rem; }
</style>

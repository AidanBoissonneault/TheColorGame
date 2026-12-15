<script setup lang="ts">
import { ref } from "vue";
import FriendRooms from "../../../../packages/ui/src/components/ui/FriendRooms.vue";
import PlayerToken from "../../../../packages/ui/src/components/lobby/PlayerToken.vue";
import RoomCode from "../../../../packages/ui/src/components/ui/RoomCode.vue";
import CardFan from "../components/CardFan.vue";
import type { Table } from "../game/engine";
import { levels } from "../practice/bots";
import type { PracticeOptions } from "../practice/match";
const props = defineProps<{
  player: { name: string; icon?: string | null } | null;
  room?: Table;
  busy: boolean;
  viewer?: boolean;
  host: boolean;
  initialCode: string;
  resumeCode?: string;
}>();
const emit = defineEmits<{
  enter: [name: string, code?: string];
  practice: [options: PracticeOptions];
  start: [config: Table["config"]];
  leave: [];
  clearError: [];
}>();
const code = ref(props.initialCode);
const tabs = ["Create room", "Join room", "Practice"];
const tab = ref(code.value ? 1 : 0);
const name = ref("");
const config = defineModel<Table["config"]>("config", { required: true });
const bots = ref(3),
  level = ref(1),
  unlimited = ref(false);
function deactivate(el: Element) {
  (el as HTMLElement).inert = true;
}
function friend(code: string, watching: boolean) {
  location.assign("/poker?" + (watching ? "watch" : "room") + "=" + code);
}
function submit() {
  const who = props.player?.name || name.value.trim();
  if (tab.value === 2)
    emit("practice", {
      name: who || "You",
      icon: props.player?.icon ?? undefined,
      count: bots.value,
      level: level.value,
      unlimited: unlimited.value,
      config: { ...config.value },
    });
  else emit("enter", who, tab.value === 1 ? code.value : undefined);
}
</script>
<template>
  <main class="entry">
    <h1 class="menu-title">
      The <span>Memory Hold'em</span> Game<span>.</span>
    </h1>
    <TransitionGroup
      tag="div"
      class="panels"
      name="slide-panel"
      @before-leave="deactivate"
    >
      <section
        :key="tab === 2 ? 'practice' : 'online'"
        class="setup primary-panel"
      >
        <template v-if="room">
          <h2>Room code</h2>
          <RoomCode :code="room.code" reel-color="#57e4b1" />
          <p>Players · {{ room.players.length }} / 8</p>
          <div v-for="p in room.players" :key="p.id" class="person">
            <PlayerToken :seat="p.seat" :icon="p.icon" /> {{ p.name }}
            <small v-if="p.id === room.hostId">Host</small>
          </div>
          <a v-if="viewer" href="/poker">Leave</a>
          <button
            v-else
            class="button quiet"
            :disabled="busy"
            @click="emit('leave')"
          >
            Leave room
          </button>
        </template>
        <template v-else>
          <a v-if="resumeCode" :href="'/poker?room=' + resumeCode"
            >Resume room {{ resumeCode }}</a
          >
          <div class="segmented">
            <button
              v-for="(label, i) in tabs"
              :key="label"
              :aria-pressed="tab === i"
              @click="
                tab = i;
                emit('clearError');
              "
            >
              {{ label }}
            </button>
          </div>
          <form @submit.prevent="submit">
            <label v-if="!player"
              >Your name<input
                v-model="name"
                :required="tab !== 2"
                maxlength="24"
                :placeholder="tab === 2 ? 'You' : 'Name'"
            /></label>
            <p v-else>Playing as {{ player.name }}</p>
            <div v-if="tab !== 2" class="code-field">
              <span>Room code</span
              ><RoomCode
                :code="tab === 1 ? code : 'NEW'"
                :editable="tab === 1"
                :spin="false"
                reel-color="#57e4b1"
                preview
                @update:code="code = $event"
              />
            </div>
            <template v-if="tab === 2">
              <label
                >Opponents<select v-model="bots">
                  <option v-for="n in 7" :key="n" :value="n">
                    {{ n }}
                  </option>
                </select></label
              >
              <label
                >Difficulty<select v-model="level">
                  <option
                    v-for="(option, i) in levels"
                    :key="option"
                    :value="i"
                  >
                    {{ option }}
                  </option>
                </select></label
              >
              <label class="check"
                ><input type="checkbox" v-model="unlimited" /> Unlimited
                memorization</label
              >
            </template>
            <button class="button primary" :disabled="busy">
              <Transition name="verb" mode="out-in"
                ><span :key="tab">{{
                  tab === 2 ? "Start practice" : tabs[tab]
                }}</span></Transition
              >
            </button>
          </form>
          <FriendRooms
            v-if="player && tab === 1"
            game="poker"
            :busy="busy"
            @select="friend"
          />
        </template>
      </section>
      <section
        :key="tab === 2 ? 'settings' : 'instructions'"
        class="setup info-panel"
      >
        <template v-if="host || (!room && tab === 2)">
          <h2>Table settings</h2>
          <div class="settings">
            <label
              >Starting chips<input
                type="number"
                min="100"
                max="100000"
                v-model.number="config.chips"
            /></label>
            <label
              >Big blind<input
                type="number"
                step="2"
                min="2"
                max="1000"
                v-model.number="config.blind"
            /></label>
            <label
              >Memory (sec)<input
                type="number"
                min="5"
                max="120"
                :disabled="!room && unlimited"
                v-model.number="config.memory"
            /></label>
            <label
              >Turn (sec)<input
                type="number"
                min="5"
                max="120"
                v-model.number="config.turn"
            /></label>
          </div>
          <p>
            Small blind · {{ config.blind / 2 }}<br />Timers · 5 to 120 seconds
          </p>
          <button
            v-if="host"
            class="button primary"
            :disabled="busy || room!.players.length < 2"
            @click="emit('start', config)"
          >
            {{
              room!.players.length < 2 ? "Waiting for players" : "Deal cards"
            }}
          </button>
        </template>
        <template v-else>
          <CardFan />
          <h2>{{ room ? "Waiting for the host" : "How to play" }}</h2>
          <p>
            Memorize 16 cards from your own shuffle. After the final bet on the
            river, choose two from memory for showdown.
          </p>
          <p>
            Bet before the flop, then after the flop, turn and river. Make the
            best five-card hand or get everyone else to fold. Win all the chips
            to finish.
          </p>
          <p>
            Miss a pick and two cards are dealt at random. Miss a bet and you
            check if possible, otherwise fold.
          </p>
        </template>
      </section>
    </TransitionGroup>
  </main>
</template>
<style scoped>
.entry {
  view-transition-name: poker-game;
  width: min(920px, 100%);
  margin: auto;
  display: grid;
  gap: 32px;
}
.menu-title span,
h2,
small {
  color: #57e4b1;
}
.panels,
.settings {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}
.setup,
form {
  display: grid;
  align-content: start;
  gap: 18px;
  min-width: 0;
}
.setup {
  background: var(--panel);
  padding: clamp(16px, 3vw, 32px);
  border-radius: 16px;
  box-shadow: 0 6px #080808;
}
.code-field {
  display: grid;
  gap: 8px;
  color: #d2d6d9;
  font-size: 0.85rem;
}
.panels {
  isolation: isolate;
}
.primary-panel {
  grid-area: 1 / 1;
}
.info-panel {
  grid-area: 1 / 2;
}
@media (max-width: 680px) {
  .info-panel {
    grid-area: 2 / 1;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .slide-panel-leave-active {
    animation: lift-away 0.27s ease-in both;
    z-index: 2;
  }
  .slide-panel-enter-active {
    animation: slide-drop 0.54s ease-out both;
  }
  .verb-enter-active,
  .verb-leave-active {
    transition:
      opacity 0.1s,
      transform 0.1s;
  }
  .verb-enter-from {
    opacity: 0;
    transform: translateY(6px);
  }
  .verb-leave-to {
    opacity: 0;
    transform: translateY(-6px);
  }
}
@keyframes lift-away {
  35% {
    transform: translateY(-14px);
    box-shadow: 0 18px 0 #080808;
  }
  to {
    transform: translate(-110vw, -14px);
  }
}
@keyframes slide-drop {
  0%,
  36% {
    transform: translate(110vw, -14px);
  }
  78% {
    transform: translateY(-14px);
    box-shadow: 0 18px 0 #080808;
  }
  92% {
    transform: translateY(3px);
  }
  to {
    transform: none;
  }
}
.segmented {
  margin: 0;
}
.segmented button {
  padding: 10px 3px;
  font-size: clamp(0.75rem, 1.4vw, 1rem);
}
.segmented [aria-pressed="true"] {
  color: #57e4b1;
  border-bottom: 3px solid;
}
.check,
.person {
  display: flex;
  align-items: center;
  gap: 12px;
}
.person {
  overflow-wrap: anywhere;
}
small {
  margin-left: auto;
}
select {
  text-align: right;
}
@media (max-width: 680px) {
  .panels {
    grid-template-columns: 1fr;
  }
  .entry {
    gap: 14px;
  }
}
</style>

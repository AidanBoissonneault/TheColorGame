<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { colorHex, PALETTE } from "@byaidan/sdk/visuals";
import PlayerToken from "../../../../packages/ui/src/components/lobby/PlayerToken.vue";
import Card from "../components/Card.vue";
import { canRaise, type Table, type Action } from "../game/engine";

const props = defineProps<{
  table: Table;
  me: number;
  now: number;
  busy: boolean;
}>();
const emit = defineEmits<{ send: [Action]; ready: [] }>();
const t = computed(() => props.table);
const mine = computed(() => t.value.seats[props.me]);
const memory = computed(() => t.value.phase === "memory");
const picking = computed(
  () =>
    t.value.phase === "pick" &&
    mine.value &&
    !mine.value.folded &&
    !mine.value.cards.length,
);
const end = computed(() => ["showdown", "finished"].includes(t.value.phase));
const seconds = computed(() =>
  Math.max(0, Math.ceil(((t.value.deadline ?? props.now) - props.now) / 1000)),
);
const overhead = ref(false);
const selected = ref<number[]>([]);
const amount = ref(0);
const max = computed(() => (mine.value?.stack ?? 0) + (mine.value?.bet ?? 0));
const min = computed(() =>
  Math.min(max.value, t.value.price + t.value.increment),
);
watch(
  () => t.value.revision,
  () => {
    amount.value = min.value;
  },
  { immediate: true },
);
watch(
  () => t.value.hand,
  () => {
    selected.value = [];
    overhead.value = false;
  },
);
function choose(pos: number) {
  if (selected.value.includes(pos))
    selected.value = selected.value.filter((x) => x !== pos);
  else if (selected.value.length < 2) selected.value.push(pos);
}
function seatStyle(i: number) {
  const p = t.value.players[i];
  const angle =
    (2 * Math.PI * (i - Math.max(props.me, 0))) / t.value.players.length;
  const top = overhead.value || memory.value;
  const color = p.icon
    ? colorHex(p.icon)
    : PALETTE[p.seat % PALETTE.length].color;
  return {
    left: 50 - (top ? 39 : 40) * Math.sin(angle) + "%",
    top: 50 + (top ? 40 : 39) * Math.cos(angle) + "%",
    "--token": color,
  };
}
const pot = computed(() => t.value.seats.reduce((sum, s) => sum + s.total, 0));
const message = computed(() => {
  const room = t.value;
  if (room.phase === "finished")
    return room.players.find((p) => !p.eliminated)?.name + " wins the table!";
  if (end.value)
    return room.seats
      .map((s, i) => (s.won ? room.players[i].name + " +" + s.won : ""))
      .filter(Boolean)
      .join(" / ");
  if (memory.value)
    return mine.value?.grid.length
      ? "Memorize your cards"
      : "Players are memorizing";
  if (picking.value) return "Choose two cards";
  if (room.phase === "pick") return "Waiting for picks";
  if (room.actor < 0) return "All in";
  return room.actor === props.me
    ? "Your turn"
    : room.players[room.actor].name + " to act";
});
</script>
<template>
  <main class="game">
    <header>
      <span>{{ t.code || "Practice" }} · Hand {{ t.hand }}</span>
      <strong>{{ t.phase }} {{ t.deadline ? seconds + "s" : "" }}</strong>
      <button
        class="button quiet"
        :disabled="memory"
        @click="overhead = !overhead"
      >
        {{ memory || overhead ? "Table view" : "Overhead" }}
      </button>
    </header>
    <div
      class="stage"
      :class="{ overhead: memory || overhead, choosing: memory || picking }"
    >
      <div class="surface"><div class="rail"></div></div>
      <div
        v-for="(p, i) in t.players"
        :key="p.id"
        class="seat"
        :style="seatStyle(i)"
        :class="{
          acting: t.actor === i,
          out: t.seats[i].folded,
          self: i === me,
        }"
      >
        <div v-if="t.seats[i].cards.length && !t.seats[i].folded" class="pair">
          <Card v-for="(card, j) in t.seats[i].cards" :card="card" :key="j" />
        </div>
        <div class="tag">
          <PlayerToken :seat="p.seat" :icon="p.icon" /><span>{{ p.name }}</span
          ><b v-if="i === t.button">D</b>
        </div>
        <div class="balance">
          <i :key="t.seats[i].stack"></i>{{ t.seats[i].stack }}
          <small v-if="t.seats[i].won">+{{ t.seats[i].won }}</small>
        </div>
        <small
          >{{
            t.seats[i].result ||
            (p.eliminated
              ? "Out"
              : t.seats[i].folded
                ? "Fold"
                : !t.seats[i].stack
                  ? "All in"
                  : t.seats[i].last)
          }}
          <template v-if="t.seats[i].bet && !end">
            {{ t.seats[i].bet }}</template
          >
        </small>
      </div>
      <div
        v-if="(memory && mine?.grid.length) || picking"
        class="grid"
        key="private-grid"
      >
        <div v-if="picking" class="river-row" aria-label="Community cards">
          <Card v-for="card in t.board" :key="card" :card="card" />
        </div>
        <button
          v-for="n in 16"
          :key="n"
          :disabled="memory || busy"
          :aria-label="memory ? undefined : 'Card ' + n"
          :aria-pressed="selected.includes(n - 1)"
          @click="choose(n - 1)"
        >
          <Card :card="memory ? mine.grid[n - 1] : -1" />
        </button>
      </div>
      <div v-else key="community" class="community">
        <div class="pot"><i></i> Pot {{ pot }}</div>
        <div class="row">
          <div v-for="n in 5" :key="n" class="slot">
            <Card v-if="n <= t.visible" :card="t.board[n - 1]" />
          </div>
        </div>
        <small>Blinds {{ t.config.blind / 2 }} / {{ t.config.blind }}</small>
      </div>
    </div>
    <div class="controls" :class="{ end }">
      <h2 aria-live="polite" :key="message">{{ message }}</h2>
      <button
        v-if="memory && !t.deadline"
        class="button primary"
        @click="emit('ready')"
      >
        Flip cards
      </button>
      <button
        v-if="picking"
        class="button primary"
        :disabled="selected.length !== 2 || busy"
        @click="
          emit('send', { type: 'pick', positions: [selected[0], selected[1]] })
        "
      >
        Lock in {{ selected.length }} / 2
      </button>
      <template v-if="me >= 0 && me === t.actor">
        <button
          class="button danger"
          :disabled="busy"
          @click="emit('send', { type: 'fold' })"
        >
          Fold
        </button>
        <button
          class="button primary"
          :disabled="busy"
          @click="emit('send', { type: 'call' })"
        >
          {{
            t.price === mine.bet
              ? "Check"
              : t.price >= max
                ? "Call all in " + mine.stack
                : "Call " + (t.price - mine.bet)
          }}
        </button>
        <form
          v-if="canRaise(t, mine)"
          @submit.prevent="emit('send', { type: 'raise', to: amount })"
        >
          <input
            type="number"
            aria-label="Bet total"
            :min="min"
            :max="max"
            v-model.number="amount"
            required
          />
          <button class="button secondary" :disabled="busy">
            {{ t.price ? "Raise to" : "Bet" }} {{ amount }}
          </button>
          <button
            type="button"
            class="button warning"
            :disabled="busy"
            @click="emit('send', { type: 'raise', to: max })"
          >
            All in
          </button>
        </form>
      </template>
      <a v-if="t.phase === 'finished'" class="button primary" href="/poker"
        >Play again</a
      >
      <p v-else-if="mine?.folded && me >= 0">
        {{ t.players[me].eliminated ? "Watching · out of chips" : "Folded" }}
      </p>
    </div>
  </main>
</template>
<style scoped>
.game {
  width: 100%;
  margin: auto;
  display: grid;
  gap: 10px;
}
header,
.controls,
form,
.row,
.pair,
.balance,
.tag,
.pot {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
header {
  justify-content: space-between;
  text-transform: capitalize;
}
strong,
h2 {
  color: #63f0bb;
  font-weight: normal;
}
.stage {
  position: relative;
  height: clamp(460px, 64dvh, 720px);
  perspective: 1100px;
  isolation: isolate;
}
.surface {
  position: absolute;
  inset: 5% 6%;
  transform: rotateX(31deg);
  transition:
    transform 0.6s,
    inset 0.6s,
    border-radius 0.6s;
  box-shadow:
    0 17px #30221f,
    0 26px #100e0e,
    0 40px 24px #0006;
  border: 12px solid #81563f;
  border-radius: 48%;
  background: #115743;
  padding: 14px;
  outline: 5px solid #4c3127;
}
.rail {
  height: 100%;
  border: 2px solid #429379;
  border-radius: inherit;
  box-shadow: inset 0 0 0 7px #124d40;
}
.overhead .surface {
  transform: rotateX(0deg);
}
.choosing.overhead .surface {
  border-radius: 28%;
  inset: 2% 4%;
}
.choosing .rail {
  border-radius: inherit;
}
.seat {
  position: absolute;
  translate: -50% -50%;
  width: clamp(95px, 14vw, 154px);
  padding: 9px 4px;
  border-radius: 12px;
  text-align: center;
  background: #191919;
  box-shadow: 0 4px var(--token);
  transition:
    top 0.6s,
    left 0.6s,
    opacity 0.3s,
    scale 0.3s,
    box-shadow 0.3s;
  --card: clamp(22px, 3vw, 40px);
  font-size: clamp(0.72rem, 1.3vw, 1rem);
}
.self {
  --card: clamp(35px, 6dvh, 54px);
}
.tag {
  color: var(--token);
  gap: 5px;
}
.tag span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tag :deep(.player-token) {
  width: 14px;
  height: 14px;
  min-width: 14px;
}
b {
  background: white;
  color: #141414;
  border-radius: 100%;
  padding: 2px 5px;
}
.balance {
  margin-top: 4px;
}
@keyframes chips {
  from {
    transform: translateY(-9px) rotate(20deg);
  }
}
i {
  animation: chips 0.3s ease-out;
  height: 14px;
  width: 18px;
  border: 3px dashed #ffecad;
  border-radius: 50%;
  background: #e7892b;
  box-shadow:
    0 3px #9c4621,
    0 5px #ffbd43;
  display: inline-block;
  margin-bottom: 5px;
}
small {
  color: #ffda75;
}
.pair {
  position: absolute;
  bottom: 100%;
  width: 100%;
  left: 0;
  gap: 1px;
}
.pair span:first-child {
  rotate: -8deg;
}
.pair span:last-child {
  rotate: 8deg;
}
.seat:not(.self) .pair {
  top: 106%;
  bottom: auto;
}
.acting {
  box-shadow:
    0 0 0 3px var(--token),
    0 0 18px var(--token);
  scale: 1.05;
  z-index: 1;
}
.out {
  opacity: 0.55;
}
.grid,
.community {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  display: grid;
  gap: 10px;
  justify-items: center;
}
.grid {
  grid-template-columns: repeat(4, 1fr);
  --card: min(15vw, 8.4dvh, 86px);
  transition: transform 0.5s;
}
.choosing:not(.overhead) .grid {
  transform: rotateX(16deg);
}
.choosing .seat {
  opacity: 0;
  pointer-events: none;
}
.grid:has(.river-row) {
  --card: min(16vw, 7.3dvh, 74px);
}
.river-row {
  grid-column: 1/-1;
  display: flex;
  gap: 6px;
  --card: min(11vw, 6dvh, 54px);
  margin-bottom: 6px;
}
.grid button {
  background: none;
  padding: 0;
  border: none;
  transition:
    translate 0.2s,
    scale 0.2s;
}
.grid button:not(:disabled):hover {
  scale: 1.06;
}
.grid button[aria-pressed="true"] {
  outline: 4px solid var(--yellow);
  translate: 0 -4px;
}
.community {
  --card: clamp(32px, 5vw, 60px);
  gap: 15px;
}
.row {
  transition: transform 0.6s;
  transform: perspective(600px) rotateX(18deg);
}
.overhead .row {
  transform: rotateX(0deg);
}
.slot {
  width: var(--card);
  aspect-ratio: 35/47;
  outline: 2px solid #ffffff26;
  border-radius: 5%;
}
.controls {
  min-height: 66px;
  flex-wrap: wrap;
  padding: 10px;
}
.controls input {
  width: 100px;
}
.controls.end {
  background: #191919e8;
  border-radius: 14px;
}
.controls h2 {
  animation: pop 0.25s ease;
}
@keyframes pop {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@media (max-width: 760px) {
  .stage {
    height: clamp(470px, 63dvh, 620px);
  }
  .surface {
    inset: 5% 4%;
    border-width: 7px;
    padding: 5px;
    transform: rotateX(20deg);
  }
  .seat {
    width: clamp(70px, 22vw, 105px);
    font-size: 0.68rem;
    padding: 6px 2px;
  }
  .tag {
    gap: 2px;
  }
  .tag :deep(.player-token) {
    min-width: 10px;
    width: 10px;
    height: 10px;
  }
  .community {
    --card: min(9vw, 44px);
    font-size: 0.8rem;
  }
  .row {
    gap: 3px;
  }
  .controls {
    padding: 6px;
    gap: 6px;
  }
  .controls input {
    width: 75px;
  }
  .button {
    font-size: 0.78rem;
    padding: 8px;
  }
  header {
    font-size: 0.75rem;
  }
  .grid {
    --card: min(17vw, 68px);
  }
  .seat:not(.self) {
    --card: 22px;
  }
}
@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
    transition: none !important;
  }
}
</style>

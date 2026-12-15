<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { colorHex, PALETTE } from "@byaidan/sdk/visuals";
import PlayerToken from "../../../../packages/ui/src/components/lobby/PlayerToken.vue";
import TableChips from "../components/TableChips.vue";
import ChipBreakdown from "../components/ChipBreakdown.vue";
import VictoryBurst from "../components/VictoryBurst.vue";
import Card from "../components/Card.vue";
import { canRaise, type Table, type Action } from "../game/engine";

const props = defineProps<{
  table: Table;
  me: number;
  now: number;
  busy: boolean;
  replay?: boolean;
}>();
const emit = defineEmits<{ send: [Action]; ready: [] }>();
const t = computed(() => props.table);
const mine = computed(() => t.value.seats[props.me]);
const memory = computed(() => t.value.phase === "memory");
const picking = computed(
  () =>
    !props.replay &&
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
const inspecting = ref<number | null>(null);
const colors = computed(() =>
  t.value.players.map((p) =>
    p.icon ? colorHex(p.icon) : PALETTE[p.seat % PALETTE.length].color,
  ),
);
function seatStyle(i: number) {
  const angle =
    (2 * Math.PI * (i - Math.max(props.me, 0))) / t.value.players.length;
  const top = overhead.value || memory.value;
  const color = colors.value[i];
  return {
    "--radius": top ? "39%" : "40%",
    top: 50 + (top ? 41 : 40) * Math.cos(angle) + "%",
    "--seat-x": Math.sin(angle),
    "--token": color,
  };
}
const winners = computed(() => {
  if (!end.value) return [];
  const paid = t.value.seats
    .map((s, i) => ({ i, gain: s.won - s.total }))
    .filter((x) => x.gain > 0);
  if (paid.length) return paid.map((x) => x.i);
  return t.value.seats.flatMap((s, i) => (s.won && !s.folded ? [i] : []));
});
const champion = computed(() => t.value.phase === "finished");
const pot = computed(() => t.value.seats.reduce((sum, s) => sum + s.total, 0));
const message = computed(() => {
  const room = t.value;
  if (room.phase === "finished")
    return room.players.find((p) => !p.eliminated)?.name + " wins the table!";
  if (end.value)
    return winners.value
      .map((i) => room.players[i].name + " +" + t.value.seats[i].won)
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
      <strong
        ><template v-if="end">Pot {{ pot }} &middot; </template>{{ t.phase }}
        {{ t.deadline && !replay ? seconds + "s" : "" }}</strong
      >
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
      :class="{
        overhead: memory || overhead,
        choosing: (memory && !!mine?.grid.length) || picking,
        headsUp: t.players.length === 2,
        showdown: end,
      }"
    >
      <div class="surface"><div class="rail"></div></div>
      <div
        v-for="(p, i) in t.players"
        :key="p.id"
        class="seat"
        :style="seatStyle(i)"
        :class="{
          acting: t.actor === i,
          winner: winners.includes(i),
          out: t.seats[i].folded,
          self: i === me,
        }"
      >
        <span v-if="winners.includes(i)" class="crown" aria-hidden="true" />
        <div v-if="t.seats[i].cards.length && !t.seats[i].folded" class="pair">
          <Card v-for="(card, j) in t.seats[i].cards" :card="card" :key="j" />
        </div>
        <div class="tag" :title="p.name">
          <PlayerToken :seat="p.seat" :icon="p.icon" /><span>{{ p.name }}</span
          ><b v-if="i === t.button" aria-label="Dealer">D</b>
        </div>
        <button
          type="button"
          class="balance"
          :aria-label="p.name + ' chip history'"
          @click="inspecting = i"
        >
          {{ t.seats[i].stack }}
          <small v-if="t.seats[i].won">+{{ t.seats[i].won }}</small>
        </button>
        <small class="action"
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
      <TableChips
        :table="table"
        :me="me"
        :hidden="!!((memory && mine?.grid.length) || picking)"
        @inspect="inspecting = $event"
      />
      <ChipBreakdown
        v-if="inspecting !== null"
        :seat="inspecting"
        :table="table"
        :colors="colors"
        @close="inspecting = null"
      />
      <VictoryBurst
        v-if="winners.length && !replay"
        :accent="seatStyle(winners[0])['--token']"
        :final="champion"
      />
      <Transition name="collect">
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
            :style="{
              '--deal-delay': (n - 1) * 21 + 'ms',
              '--deal-x': (9 - n) * 12 + 'px',
            }"
            :disabled="memory || busy"
            :aria-label="memory ? undefined : 'Card ' + n"
            :aria-pressed="selected.includes(n - 1)"
            @click="choose(n - 1)"
          >
            <Card :card="memory ? mine.grid[n - 1] : -1" />
          </button>
        </div>
      </Transition>
      <div
        v-if="!(memory && mine?.grid.length) && !picking"
        key="community"
        class="community"
      >
        <div v-if="!end" class="pot">Pot {{ pot }}</div>
        <div class="row">
          <div
            v-for="n in 5"
            :key="n"
            class="slot"
            :style="{ '--deal-delay': n <= 3 ? (n - 1) * 90 + 'ms' : '0ms' }"
          >
            <Card v-if="n <= t.visible" :card="t.board[n - 1]" />
          </div>
        </div>
        <small v-if="!end"
          >Blinds {{ t.config.blind / 2 }} / {{ t.config.blind }}</small
        >
      </div>
    </div>
    <div class="controls" :class="{ end, champion }">
      <h2 aria-live="polite" :key="message">{{ message }}</h2>
      <button
        v-if="memory && !t.deadline && !replay"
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
      <template v-if="!replay && me >= 0 && me === t.actor">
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
            inputmode="numeric"
            aria-label="Bet total"
            :min="min"
            :max="max"
            v-model.number="amount"
            required
          />
          <button class="button secondary" :disabled="busy">
            {{ t.price ? "Raise" : "Bet"
            }}<span class="total">{{ t.price ? "to " : "" }}{{ amount }}</span>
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
      <p v-if="mine?.folded && me >= 0 && !end">
        {{ t.players[me].eliminated ? "Watching · out of chips" : "Folded" }}
      </p>
    </div>
  </main>
</template>
<style scoped>
.game {
  width: 100%;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  gap: 6px;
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
  padding-top: 6px;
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
  min-height: 0;
  container-type: size;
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
  border-radius: 20%;
  inset: 0 2%;
}
.choosing .rail {
  border-radius: inherit;
}
.seat {
  position: absolute;
  left: calc(50% - var(--radius) * var(--seat-x));
  translate: -50% -50%;
  width: clamp(110px, 15vw, 168px);
  border-radius: 14px;
  text-align: center;
  background: #191c23;
  color: #fff;
  box-shadow:
    0 0 0 3px #101116,
    0 6px 0 2px #101116,
    0 10px 14px #0006;
  transition:
    top 0.6s,
    left 0.6s,
    opacity 0.3s,
    scale 0.3s,
    box-shadow 0.3s;
  --card: min(6.2vw, 10cqh, 68px);
  font-size: clamp(0.8rem, 1.45vw, 1.12rem);
}
.self {
  --card: min(7vw, 10.8cqh, 78px);
}
.tag {
  position: relative;
  border-radius: 14px 14px 0 0;
  border-top: 4px solid var(--token);
  background: color-mix(in srgb, var(--token) 23%, #151923);
  padding: 6px 10px;
  gap: 7px;
  line-height: 1.1;
}
.tag span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tag :deep(.player-token) {
  width: 22px;
  height: 22px;
  border-width: 2px;
}
.tag :deep(.player-token)::after {
  inset: 4px;
}
b {
  position: absolute;
  top: -11px;
  right: -7px;
  display: grid;
  place-items: center;
  background: #fff4cd;
  color: #201b13;
  border-radius: 50%;
  width: 1.6em;
  aspect-ratio: 1;
  border: 2px dashed #72562c;
  box-shadow:
    0 2px #bb9147,
    0 0 0 2px #101116;
  font-weight: normal;
}
.balance {
  background: transparent;
  color: inherit;
  border: none;
  width: 100%;
  transition: color 0.2s;
  min-height: 1.85em;
  gap: 7px;
  padding: 5px 0;
}
.balance:hover {
  color: #ffda75;
}
.action:not(:empty) {
  display: block;
  margin: 0 5px 5px;
  padding: 3px 2px;
  border-radius: 4px 4px 9px 9px;
  background: #0f1116;
  line-height: 1.1;
}
.acting .tag {
  background: color-mix(in srgb, var(--token) 36%, #121318);
}
.acting::before {
  content: "";
  position: absolute;
  bottom: calc(100% + 9px);
  left: 50%;
  translate: -50%;
  width: 22px;
  height: 11px;
  clip-path: polygon(0 0, 100% 0, 50% 100%);
  background: #ffda75;
}
small {
  color: #ffda75;
}
.pair {
  position: absolute;

  width: 100%;
  left: 0;
  gap: 3px;
  bottom: calc(100% + 8px);
}
.pair span {
  outline: 2px solid var(--token);
  box-shadow:
    0 4px #111,
    0 7px 6px #0005;
  transition: translate 0.2s;
}
.pair span:hover {
  translate: 0 -5px;
}
.pair span:first-child {
  rotate: -8deg;
}
.pair span:last-child {
  rotate: 8deg;
}
.seat:not(.self) .pair {
  top: calc(100% + 10px);
  bottom: auto;
}
.acting {
  box-shadow:
    0 0 0 3px #ffda75,
    0 6px 0 3px #96682c,
    0 11px 15px #0006;
  scale: 1.035;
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
  --card: min(20vw, 16.5cqh, 142px);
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
  --card: min(20vw, 13.6cqh, 122px);
}
.river-row {
  grid-column: 1/-1;
  display: flex;
  gap: 6px;
  --card: min(15vw, 11.5cqh, 100px);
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
  --card: min(8vw, 15cqh, 94px);
  gap: 10px;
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
  .surface {
    inset: 5% 4%;
    border-width: 7px;
    padding: 5px;
    transform: rotateX(20deg);
  }
  .seat {
    width: clamp(62px, 19.7vw, 112px);
    font-size: 0.68rem;
    padding: 0;
    --card: min(9vw, 7.5cqh);
  }
  .tag {
    gap: 3px;
    padding: 4px 3px;
  }
  .tag :deep(.player-token) {
    width: 14px;
    height: 14px;
  }
  .community {
    --card: min(9.15vw, 66px);
    font-size: 0.8rem;
  }
  .headsUp .community {
    --card: min(15vw, 14cqh);
  }
  .headsUp .seat {
    --card: min(15vw, 11cqh);
    width: min(34vw, 148px);
    font-size: 0.82rem;
  }
  .row {
    gap: 3px;
  }

  .button {
    font-size: 0.78rem;
    padding: 8px;
  }
  header {
    font-size: 0.75rem;
  }
  .grid {
    gap: 7px;
  }
  .self {
    --card: min(10vw, 8.5cqh);
  }
  .action:not(:empty) {
    margin: 0 2px 3px;
    padding: 2px 0;
  }
  .balance {
    gap: 3px;
  }

  .seat {
    left: calc(50% - 39% * var(--seat-x));
  }
}

@media (max-width: 760px), (max-height: 560px) {
  .game {
    gap: 3px;
  }
  .stage {
    margin-block: 10px;
  }
  header {
    font-size: clamp(10px, 3vw, 13px);
    gap: 3px;
  }
  header .button {
    min-height: 32px;
    padding: 4px 7px;
    font-size: inherit;
  }
  .controls {
    padding: 4px 0 6px;
    gap: 5px;
    align-content: center;
    min-height: 82px;
  }
  .controls h2 {
    flex: 0 0 100%;
    text-align: center;
    font-size: 16px;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .controls:has(form) {
    display: grid;
    grid-template-columns: auto auto minmax(0, 1fr) auto auto;
    max-width: 540px;
    width: 100%;
    justify-self: center;
  }
  .controls:has(form) h2 {
    grid-column: 1 / -1;
  }
  .controls form {
    display: contents;
  }
  .controls .button,
  .controls input {
    min-width: 0;
    height: 42px;
    min-height: 0;
    padding: 5px clamp(4px, 1.6vw, 12px);
    font-size: clamp(11px, 3.25vw, 15px);
    white-space: nowrap;
  }
  .controls input {
    width: 100%;
    padding: 3px;
    translate: 0 -4px;
    font-size: 16px;
    text-align: center;
    appearance: textfield;
  }
  .controls input::-webkit-inner-spin-button,
  .controls input::-webkit-outer-spin-button {
    appearance: none;
  }
  .total {
    display: none;
  }
  .community {
    --card: min(9.15vw, 13cqh, 66px);
    gap: 5px;
  }
}
@media (max-height: 560px) {
  .controls {
    min-height: 0;
    padding: 0 0 4px;
    gap: 3px;
  }
  .controls h2 {
    font-size: 13px;
  }
  .controls .button,
  .controls input {
    height: 32px;
  }
  header {
    padding-top: 5px;
  }
  .stage .seat {
    scale: 0.76;
    font-size: 11px;
  }
  .stage .chip-layer {
    --chip-width: clamp(20px, 10cqh, 30px);
  }
  .stage :deep(.pool) {
    --chip-width: clamp(18px, 8cqh, 24px);
  }
  .stage .balance {
    min-height: 0;
    padding: 1px;
  }
  .stage .tag {
    padding: 1px;
  }
  .stage .community {
    font-size: 11px;
    gap: 2px;
  }
  .grid {
    gap: 4px;
    --card: min(16vw, 15cqh);
  }
  .grid:has(.river-row) {
    --card: min(16vw, 12cqh);
  }
  .river-row {
    margin: 0;
  }
}

.crown {
  position: absolute;
  z-index: 2;
  width: clamp(25px, 3.2vw, 44px);
  top: -8px;
  left: 0;
  translate: -33% -43%;
  rotate: -10deg;
  aspect-ratio: 15 / 10;
  filter: drop-shadow(0 3px #17141f);
}
.crown::before,
.crown::after {
  content: "";
  position: absolute;
  background: #ffda40;
}
.crown::before {
  inset: 0 0 30%;
  clip-path: polygon(
    0 14%,
    13% 14%,
    13% 43%,
    26% 43%,
    26% 57%,
    33% 57%,
    33% 29%,
    43% 29%,
    43% 0,
    57% 0,
    57% 29%,
    67% 29%,
    67% 57%,
    74% 57%,
    74% 43%,
    87% 43%,
    87% 14%,
    100% 14%,
    100% 71%,
    93% 71%,
    93% 100%,
    7% 100%,
    7% 71%,
    0 71%
  );
}
.crown::after {
  inset: 80% 7% 0;
  box-shadow: inset 0 -2px #ff9c22;
}
.winner {
  z-index: 2;
  box-shadow:
    0 0 0 3px #ffdb60,
    0 6px #9e6622,
    0 11px 20px #0006;
}
.winner .action {
  background: #ffdb60;
  color: #211709;
}
.winner .pair .equ-card {
  outline-color: #ffd54d;
}
.controls.end h2 {
  color: #ffe283;
  text-align: center;
}
.controls.champion h2 {
  font-size: clamp(1.15rem, 2.3vw, 1.8rem);
}
.pair .equ-card:last-child {
  --deal-delay: 0.14s;
  --deal-x: 44px;
}
.grid button[aria-pressed="true"] {
  scale: 1.07;
  translate: 0 -6px;
}
@media (prefers-reduced-motion: no-preference) {
  .winner {
    animation: win-pop 0.65s 0.35s both;
  }
  .crown {
    animation: land 0.65s 0.4s backwards;
  }
  .winner .pair {
    animation: lift-hand 0.75s 0.7s both;
  }
  .controls.end h2 {
    animation: win-pop 0.6s 0.12s both;
  }
  .collect-leave-active {
    animation: collect 0.55s ease-in both;
    pointer-events: none;
    z-index: 3;
  }
  .collect-leave-active .equ-card {
    animation: turn-over 0.32s ease-in-out both;
  }
}
@keyframes collect {
  0%,
  40% {
    opacity: 1;
    scale: 1;
  }
  100% {
    opacity: 0;
    scale: 0.45;
    translate: -50% -80%;
  }
}
@keyframes turn-over {
  to {
    transform: perspective(700px) rotateY(180deg);
  }
}
@keyframes win-pop {
  0%,
  100% {
    scale: 1;
  }
  45% {
    scale: 1.09;
  }
  75% {
    scale: 0.98;
  }
}
@keyframes lift-hand {
  50% {
    scale: 1.1;
  }
}
@keyframes land {
  0% {
    opacity: 0;
    transform: translateY(-32px) rotate(-35deg) scale(1.6);
  }
  70% {
    transform: translateY(3px) rotate(8deg);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
    transition: none !important;
  }
}
</style>

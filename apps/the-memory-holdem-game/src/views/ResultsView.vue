<script setup lang="ts">
import { computed, ref } from "vue";
import { colorHex, PALETTE } from "@byaidan/sdk/visuals";
import type { Table } from "../game/engine";
import PlayerToken from "../../../../packages/ui/src/components/lobby/PlayerToken.vue";
import VictoryBurst from "../components/VictoryBurst.vue";
import ChipStack from "../components/ChipStack.vue";
import ChipBreakdown from "../components/ChipBreakdown.vue";
import Card from "../components/Card.vue";
const props = defineProps<{
  table: Table;
  me: number;
  practice: boolean;
  busy: boolean;
}>();
defineEmits<{ playAgain: []; watch: []; leave: []; replay: [] }>();
const done = computed(() => props.table.phase === "finished");
const remaining = computed(() =>
  props.table.players.filter((p) => !p.eliminated),
);
const winner = computed(() => (done.value ? remaining.value[0] : undefined));
const won = computed(
  () => !!winner.value && winner.value.id === props.table.players[props.me]?.id,
);
const featured = computed(() => winner.value ?? props.table.players[props.me]);
const accent = computed(() =>
  featured.value.icon
    ? colorHex(featured.value.icon)
    : PALETTE[featured.value.seat].color,
);
const breakdown = ref(false);
const colors = computed(() =>
  props.table.players.map((p) =>
    p.icon ? colorHex(p.icon) : PALETTE[p.seat].color,
  ),
);
const result = computed(() => props.table.seats[featured.value.seat]);
</script>
<template>
  <main class="results" :style="{ '--token': accent }">
    <VictoryBurst v-if="won || me < 0" :accent="accent" final />
    <section class="finish">
      <div class="kicker">
        {{ practice ? "Practice" : "Room " + table.code }} &middot; Hand
        {{ table.hand }}
      </div>
      <div class="medallion">
        <PlayerToken :seat="featured.seat" :icon="featured.icon" />
        <svg v-if="winner" viewBox="0 0 36 24" aria-hidden="true">
          <path
            fill="#ffcf36"
            stroke="#422505"
            stroke-width="2"
            d="M1 4L11 10L18 1L25 10L35 4L31 22H5Z"
          />
          <path fill="#fff4a8" d="M6 15H30V18H6Z" />
          <path fill="#ef5349" d="M15 9H21V14H15Z" />
        </svg>
      </div>
      <h1 aria-live="polite">
        {{
          won
            ? "You win!"
            : me < 0
              ? "Table winner"
              : done || practice
                ? "You lost"
                : "Out of chips"
        }}
      </h1>
      <p v-if="winner" data-testid="winner">
        <strong>{{ winner.name }}</strong> won the table with
        {{ result.stack }} chips.
      </p>
      <p v-else-if="practice">
        Your stack is empty. Try another game with the same settings.
      </p>
      <p v-else>
        {{ remaining.length }} players are still in. Watch the table or leave
        the room.
      </p>
      <template v-if="winner && result.cards.length">
        <div class="hand">
          <Card v-for="card in result.cards" :key="card" :card="card" />
        </div>
        <p>{{ result.result }}</p>
      </template>
      <button
        v-if="winner && result.chips"
        class="haul"
        @click="breakdown = true"
      >
        <ChipStack :amount="result.stack" :unit="table.config.chips" /><span>Chip breakdown</span>
      </button>
      <ChipBreakdown
        v-if="breakdown"
        :seat="featured.seat"
        :table="table"
        :colors="colors"
        @close="breakdown = false"
      />
      <div class="actions">
        <button
          v-if="me >= 0 && (done || practice)"
          class="button primary"
          data-testid="play-again"
          :disabled="busy"
          @click="$emit('playAgain')"
        >
          Play again
        </button>
        <button
          v-if="!done && !practice"
          class="button primary"
          data-testid="watch-table"
          @click="$emit('watch')"
        >
          Watch table
        </button>
        <button
          v-if="done || practice"
          class="button secondary"
          data-testid="open-replay"
          @click="$emit('replay')"
        >
          Watch replay
        </button>
        <button
          class="button secondary"
          data-testid="new-game"
          :disabled="busy"
          @click="$emit('leave')"
        >
          Leave
        </button>
      </div>
    </section>
  </main>
</template>
<style scoped>
.haul {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: transparent;
  color: #ffda62;
  border: 0;
  --chip-width: 36px;
}
.haul:hover {
  text-decoration: underline;
}
.results {
  position: relative;
  display: grid;
  place-items: center;
  flex: 1;
  isolation: isolate;
}
.finish {
  width: min(620px, 100%);
  padding: clamp(24px, 4vw, 50px) 18px;
  display: grid;
  justify-items: center;
  gap: 16px;
  text-align: center;
  background: #17191ded;
  border-radius: 24px;
  overflow-wrap: anywhere;
}
.kicker {
  color: #ccc;
}
h1 {
  font-size: clamp(2rem, 6vw, 4.25rem);
  line-height: 1;
  color: #ffda62;
  text-shadow: 0 5px #764319;
}
p {
  max-width: 36ch;
}
strong {
  color: var(--token);
  font-weight: normal;
}
.medallion {
  position: relative;
  margin: 24px 0 6px;
}
.medallion :deep(.player-token) {
  display: block;
  width: 62px;
  height: 62px;
  outline: 4px solid #fff2c4;
  outline-offset: 4px;
}
.medallion svg {
  position: absolute;
  width: 46px;
  top: -29px;
  left: 9px;
  rotate: -10deg;
}
.actions,
.hand {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 10px;
}
.hand {
  --card: clamp(56px, 10vw, 80px);
  gap: 4px;
}
.hand > *:first-child {
  rotate: -8deg;
}
.hand > *:last-child {
  rotate: 8deg;
  --deal-delay: 0.15s;
}
@media (prefers-reduced-motion: no-preference) {
  .medallion {
    animation: arrive 0.55s ease-out both;
  }
  @keyframes arrive {
    from {
      transform: translateY(-22px) scale(0.5);
      opacity: 0;
    }
    65% {
      transform: scale(1.13);
    }
  }
}
</style>

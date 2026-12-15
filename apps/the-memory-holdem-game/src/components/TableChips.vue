<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from "vue";
import type { Table } from "../game/engine";
import { tokens } from "../game/tokens";
import ChipStack from "./ChipStack.vue";
const props = defineProps<{
  table: Table;
  me: number;
  hidden: boolean;
}>();
const emit = defineEmits<{ inspect: [index: number] }>();
const end = computed(() =>
  ["showdown", "finished"].includes(props.table.phase),
);
const seed = Math.floor(Math.random() * 1000000) + 1;
function position(i: number) {
  const angle =
    ((i - Math.max(0, props.me)) * Math.PI * 2) / props.table.seats.length;
  const x = -Math.sin(angle),
    y = Math.cos(angle);
  // Leave the center clear for community cards and the outer rail for names.
  const pole = Math.abs(x) < 0.01,
    side = Math.abs(y) < 0.32;
  const desktop = pole
    ? [50 + y * 13, y > 0 ? 81 : 30, 16]
    : side
      ? [50 + x * 28, 48 + y * 20, 18]
      : [50 + Math.sign(x) * 19, y > 0 ? 73 : 39, y > 0 ? 15 : 14];
  const phone = pole
    ? [
        50 + y * (props.table.seats.length === 2 ? 21 : 10),
        y > 0 ? 81 : 30,
        y > 0 ? 12 : 10,
      ]
    : side
      ? [50 + x * 31, 40 + y * 14, 11]
      : [50 + Math.sign(x) * 17, y > 0 ? 69 : 41, 11];
  return {
    "--cap": desktop[2] + "cqh",
    "--mobile-cap": phone[2] + "cqh",
    "--x": desktop[0],
    "--y": desktop[1],
    "--mx": phone[0],
    "--my": phone[1],
  };
}
interface Flight {
  key: number;
  seat: number;
  value: number;
  out: boolean;
  start: number;
  launched?: boolean;
}
const layer = ref<HTMLElement>();
const flights = ref<Flight[]>([]);
const pot = computed(() =>
  end.value
    ? flights.value.reduce((sum, f) => sum + (f.launched ? 0 : f.value), 0)
    : props.table.seats.reduce((sum, s) => sum + s.total, 0) -
      flights.value.reduce((sum, f) => sum + f.value, 0),
);
function balance(i: number) {
  return (
    props.table.seats[i].stack -
    flights.value.reduce(
      (sum, f) =>
        sum + (f.seat !== i ? 0 : f.out ? f.value : f.launched ? 0 : -f.value),
      0,
    )
  );
}
let serial = 0;
let frame = 0;
const duration = 440;
function animate(now: number) {
  frame = 0;
  const root = layer.value;
  if (!root) return;
  const banks = root.querySelectorAll<HTMLElement>(".bank");
  const pool = root.querySelector<HTMLElement>(".pool")!;
  // Track the actual top face, including compressed stacks and mobile layouts.
  function anchor(el: HTMLElement) {
    const tower = el.querySelector<HTMLElement>(".tower");
    const width = tower?.offsetWidth || pool.offsetWidth;
    return {
      x: el.offsetLeft,
      y: el.offsetTop - (tower?.offsetHeight ?? 0) + (tower ? width * 0.31 : 0),
      width,
    };
  }
  const center = anchor(pool);
  const moving = root.querySelectorAll<HTMLElement>(".flight");
  const paths = flights.value.map((f) => {
    const bank = anchor(banks[f.seat]);
    return f.out ? [center, bank] : [bank, center];
  });
  flights.value.forEach((f, i) => {
    const el = moving[i];
    if (!el || now < f.start) return;
    f.launched = true;
    const [a, b] = paths[i];
    const t = Math.min(1, (now - f.start) / duration);
    const u = t * t * (3 - 2 * t);
    const width = a.width + (b.width - a.width) * u;
    const x = a.x + (b.x - a.x) * u;
    const y = a.y + (b.y - a.y) * u - Math.sin(Math.PI * t) * 32 - width * 0.11;
    el.style.visibility = "visible";
    el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-42%) scale(${width / 40})`;
  });
  if (flights.value.some((f) => now >= f.start + duration))
    flights.value = flights.value.filter((f) => now < f.start + duration);
  if (flights.value.length) frame = requestAnimationFrame(animate);
}
onUnmounted(() => cancelAnimationFrame(frame));
watch(
  () => [props.table, props.hidden] as const,
  ([table, hidden], previous) => {
    const prior = previous?.[0];
    const fresh = !prior || prior.hand !== table.hand || previous?.[1];
    if (
      fresh ||
      hidden ||
      end.value !== ["showdown", "finished"].includes(prior.phase)
    )
      flights.value = [];
    if (hidden || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    if (end.value && !fresh && ["showdown", "finished"].includes(prior.phase))
      return;
    const now = performance.now();
    table.seats.forEach((s, seat) => {
      const amount = end.value
        ? s.won
        : s.total - (fresh ? 0 : prior.seats[seat].total);
      if (amount <= 0) return;
      const chips = tokens(amount, table.config.chips);
      chips.forEach(({ value }, i) =>
        flights.value.push({
          key: ++serial,
          seat,
          value,
          out: end.value,
          start: now + i * Math.min(62, 380 / chips.length),
        }),
      );
    });
    if (!frame && flights.value.length) frame = requestAnimationFrame(animate);
  },
  { immediate: true },
);
</script>
<template>
  <div ref="layer" class="chip-layer" v-show="!hidden">
    <button
      v-for="(s, i) in table.seats"
      :key="table.players[i].id"
      class="bank"
      :style="position(i)"
      :disabled="!s.stack"
      :aria-label="table.players[i].name + ' chip breakdown, ' + s.stack"
      @click="emit('inspect', i)"
    >
      <ChipStack
        :seed="seed + i * 7919"
        :amount="balance(i)"
        :unit="table.config.chips"
      />
    </button>
    <div class="pool">
      <ChipStack :amount="pot" :unit="table.config.chips" />
    </div>
    <div v-for="f in flights" :key="f.key" class="flight">
      <ChipStack :amount="f.value" :unit="f.value * 8" />
    </div>
  </div>
</template>
<style scoped>
.chip-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 3;
  --chip-width: clamp(34px, 4.7cqw, 56px);
  --pot-x: 50%;
  --pot-y: 32%;
}
.bank,
.pool {
  position: absolute;
  translate: -50% -100%;
  left: calc(var(--x) * 1%);
  top: calc(var(--y) * 1%);
}
.bank {
  pointer-events: auto;
  display: grid;
  place-items: end center;
  background: none;
  padding: 0;
  border: 0;
  min-width: 32px;
  min-height: 32px;
  transition: scale 0.2s;
  transform-origin: bottom;
}
.bank :deep(.tower) {
  max-height: var(--cap);
}
.bank:disabled {
  pointer-events: none;
}
.bank:hover,
.bank:focus-visible {
  scale: 1.12;
  z-index: 1;
}
.pool {
  left: var(--pot-x);
  top: var(--pot-y);
  --chip-width: clamp(32px, 4cqw, 46px);
  width: var(--chip-width);
  max-height: 12cqh;
}
.pool :deep(.tower) {
  width: var(--chip-width);
  max-height: 12cqh;
}
.flight {
  position: absolute;
  top: 0;
  left: 0;
  visibility: hidden;
  --chip-width: 40px;
  transform-origin: 50% 42%;
  will-change: transform;
}
@media (max-width: 760px) {
  .chip-layer {
    --chip-width: clamp(22px, 6.7cqw, 36px);
    --pot-y: 33%;
  }
  .bank :deep(.tower) {
    max-height: var(--mobile-cap);
  }
  .bank {
    --x: var(--mx) !important;
    --y: var(--my) !important;
  }
  .pool {
    --chip-width: 27px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .bank {
    transition: none;
  }
  .flight {
    display: none;
  }
}
</style>

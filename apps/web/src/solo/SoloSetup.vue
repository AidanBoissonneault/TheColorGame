<script setup lang="ts">
import { ref, nextTick } from "vue";
import TilePicker from "../components/ui/TilePicker.vue";
import { createSquareArena, type Tile } from "@byaidan/sdk/board";
import { type ClockId } from "@byaidan/sdk/timer";
import ClockPicker from "../components/ui/ClockPicker.vue";
const tile = ref<Tile>("square");
const preset = ref<ClockId>("classic");
type Screen = "tiles" | "rival" | "clock" | "arena" | "gallery";
const screen = ref<Screen>("rival");
import { useRoom } from "../composables/useRoom";
import { bots, presets, tilePreset, type Bot } from "./bot";
const { startSolo, busy } = useRoom();
const bot = ref<Bot>();
const heading = ref<HTMLElement>();
function deactivate(element: Element) {
  (element as HTMLElement).inert = true;
}
function step(next: Screen, rival = bot.value) {
  screen.value = next;
  bot.value = next === "rival" ? undefined : rival;
  nextTick(() => heading.value?.focus({ preventScroll: true }));
}
const options = [
  {
    title: "Create your own",
    hint: "Draw a custom board",
    icon: "✎",
    accent: "#62edba",
    action: () => startSolo(bot.value!, "custom", preset.value, tile.value),
  },
  {
    title: "Pick a preset",
    hint: "Explore four shapes",
    icon: "◆",
    accent: "#52ccff",
    action: () => step("gallery"),
  },
  {
    title: "Classic 8×8",
    hint: "64 open tiles",
    icon: "▦",
    accent: "#ffd360",
    action: () => startSolo(bot.value!, createSquareArena(8), preset.value, tile.value),
  },
  {
    title: "Skip",
    hint: "Let the bot pick",
    icon: "?",
    accent: "#ff93d6",
    action: () => startSolo(bot.value!, null, preset.value, tile.value),
  },
];
</script>
<template>
  <section
    class="menu-form-content solo"
    :style="{ '--ink': bot?.accent ?? '#52ccff' }"
  >
    <Transition name="menu-slide" @before-leave="deactivate">
      <div :key="screen" class="solo-step">
        <div class="line">
          <strong>Single player {{ bot ? " / " + bot.name : "" }}</strong>
          <button
            v-if="bot"
            class="back"
            @click="
              step(
                screen === 'tiles' ? 'clock' : screen === 'clock'
                  ? 'rival'
                  : screen === 'gallery'
                    ? 'arena'
                    : 'tiles',
              )
            "
          >
            ← Back
          </button>
          <span v-else>01 / 04</span>
        </div>
        <h2 tabindex="-1" ref="heading">
          {{
            screen === "tiles" ? "Choose your tiles" : screen === "clock"
              ? "Choose your clock"
              : screen === "gallery"
                ? "Pick a preset"
                : bot
                  ? "Choose your arena"
                  : "Choose your rival"
          }}
        </h2>
        <div v-if="!bot" class="rivals">
          <button
            v-for="(r, i) in bots"
            :key="r.name"
            class="tile"
            :style="{ '--ink': r.accent }"
            @click="step('clock', r)"
          >
            <svg viewBox="0 0 36 32" aria-hidden="true">
              <path
                fill="currentColor"
                d="M16 9V5h-2V1h8v4h-2v4h10v4h4v12h-4v4H6v-4H2V13h4V9z"
              />
              <rect x="6" y="13" width="24" height="11" rx="4" fill="#16161b" />
              <path
                :d="
                  [
                    'M10 20l3-3 3 3m4 0 3-3 3 3',
                    'M12 16v5m12-5v5',
                    'M10 16l6 4m4 0 6-4',
                    'M10 16l5 5m0-5-5 5m11-5 5 5m0-5-5 5',
                  ][i]
                "
                stroke="currentColor"
                stroke-width="2"
                fill="none"
              />
            </svg>
            <span class="rival-info">
              <b>{{ r.name }}</b>
              <span class="difficulty">{{ r.level }}</span>
              <small>{{ r.style }}</small>
            </span>
          </button>
        </div>
        <template v-else-if="screen === 'clock'">
          <ClockPicker :selected="preset" @choose="preset = $event" />
          <button
            class="button primary"
            style="margin-top: 20px; width: 100%"
            @click="step('tiles')"
          >
            Choose tiles →
          </button>
        </template>
        <TilePicker v-else-if="screen === 'tiles'" :selected="tile" @choose="tile = $event; step('arena')" />
        <div v-else-if="screen === 'gallery'" class="choices">
          <button
            class="tile"
            v-for="(a, i) in presets"
            :key="a.name"
            :disabled="busy"
            :style="{ '--ink': bots[i]!.accent }"
            @click="startSolo(bot, a, preset, tile)"
          >
            <svg
              :viewBox="'0 0 ' + a.width + ' ' + a.height"
              aria-hidden="true"
            >
              <rect
                v-for="c in tilePreset(a,tile).cells"
                :key="c.x + '-' + c.y"
                :x="c.x"
                :y="c.y"
                width=".85"
                height=".85"
                rx=".14"
                fill="currentColor"
              />
            </svg>
            <b>{{ a.name }}</b><small>{{ tilePreset(a,tile).cells.length }} cells</small>
          </button>
        </div>
        <div v-else class="choices">
          <button
            class="tile"
            v-for="o in options"
            :key="o.title"
            :style="{ '--ink': o.accent }"
            :disabled="busy"
            @click="o.action"
          >
            <span class="icon" aria-hidden="true">{{ o.icon }}</span>
            <b>{{ o.title }}</b><small>{{ o.hint }}</small>
          </button>
        </div>
      </div>
    </Transition>
  </section>
</template>
<style scoped>
.solo {
  overflow: clip;
  display: grid;
  align-items: start;
  grid-template-columns: minmax(0, 1fr);
  text-align: left;
  background: #202020;
  padding: clamp(14px, 3vw, 24px);
}
.solo-step {
  grid-area: 1 / 1;
}
@media (prefers-reduced-motion: reduce) {
  .solo-step {
    animation: none;
  }
}
.line,
.tile {
  display: flex;
  align-items: center;
}
.line {
  justify-content: space-between;
  color: var(--ink);
  font-size: 0.74rem;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  min-height: 32px;
}
.back {
  background: #1118;
  color: white;
  border: 0;
  border-radius: 8px;
  padding: 8px 12px;
  font-weight: 700;
  cursor: pointer;
}
h2 {
  margin: 6px 0 18px;
  font-size: clamp(1.25rem, 5vw, 1.65rem);
  outline: none;
}
.rivals,
.choices {
  display: grid;
  gap: 12px;
}
.tile {
  color: var(--ink);
  background: #303033;
  border: 1px solid #ffffff10;
  border-radius: 12px;
  box-shadow: 0 5px #101011;
  cursor: pointer;
  gap: 12px;
  text-align: left;
  padding: 10px 14px;
  font: inherit;
  transition:
    transform 0.16s,
    border-color 0.16s;
}
.tile:hover,
.tile:focus-visible {
  border-color: var(--ink);
  transform: translateY(-2px);
}
.tile:active {
  transform: translateY(3px);
}
svg {
  width: 42px;
  flex: none;
}
b {
  font-size: 1rem;
}
.rival-info {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: baseline;
  column-gap: 8px;
}
.rival-info small {
  grid-column: 1 / -1;
}
.difficulty {
  text-align: right;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #eee;
}
small {
  display: block;
  color: #ccc;
  font-size: 0.8rem;
  line-height: 1.35;
  margin-top: 2px;
}
.choices {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.choices .tile {
  flex-direction: column;
  text-align: center;
  justify-content: center;
  gap: 4px;
  min-height: 130px;
  padding: 10px 4px;
}
.icon {
  font-size: 2rem;
  font-weight: 900;
}
.choices svg {
  width: 54px;
  margin-bottom: 6px;
}
@media (max-width: 420px) {
  .tile {
    gap: 8px;
    padding: 9px;
  }
  svg {
    width: 34px;
  }
  small {
    font-size: 0.75rem;
  }
  .choices b {
    font-size: 0.89rem;
  }
}
</style>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    code?: string;
    reelColor?: string;
    preview?: boolean;
    editable?: boolean;
    formId?: string;
    fromCode?: string;
    spin?: boolean;
    delayOffset?: number;
  }>(),
  { code: "COLOR!", spin: true, delayOffset: 0 },
);
const emit = defineEmits<{ "update:code": [value: string] }>();
const colors = [
  "#ff453a",
  "#ff8c00",
  "#ffd400",
  "#36d04a",
  "#00b9ef",
  "#a05aff",
];
const reelLetters = ["R", "K", "M"];
function updateCode(event: Event) {
  const input = event.target as HTMLInputElement;
  const value = input.value
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 3);
  input.value = value;
  emit("update:code", value);
}
</script>
<template>
  <div
    class="slot-code"
    :style="{ gridTemplateColumns: `repeat(${editable ? 3 : code.length}, minmax(0, 1fr))` }"
    :class="{ 'slot-code-editable': editable }"
    :data-testid="preview ? undefined : 'room-code'"
    :aria-label="
      editable ? undefined : preview ? 'Color reels' : `Room code ${code}`
    "
  >
    <span
      v-for="index in (editable ? 3 : code.length)"
      :key="index"
      class="slot-window"
      :class="{ 'slot-empty': editable && !props.code[index - 1] }"
      :style="{
        '--reel-color': reelColor ?? colors[(index - 1) % colors.length],
        '--reel-delay': `${props.delayOffset + (index - 1) * 70}ms`,
      }"
      aria-hidden="true"
    >
      <span
        class="slot-reel"
        :class="{ 'slot-reel-still': !spin }"
        :key="editable ? 'editable' : 'display'"
      >
        <span
          class="reel-letter"
          :data-letter="fromCode?.[index - 1] ?? 'B'"
        ></span>
        <span
          v-for="(reelLetter, reelIndex) in reelLetters"
          :key="reelIndex"
          class="reel-letter"
          :data-letter="reelLetter"
        ></span>
        <span class="slot-letter">{{
          props.code[index - 1] || (editable ? "·" : "")
        }}</span>
      </span>
    </span>
    <input
      v-if="editable"
      class="slot-code-input"
      data-testid="join-code"
      :value="code"
      @input="updateCode"
      aria-label="Room code"
      :form="formId"
      autocomplete="off"
      autocapitalize="characters"
      spellcheck="false"
      maxlength="3"
      minlength="3"
      required
    />
  </div>
</template>

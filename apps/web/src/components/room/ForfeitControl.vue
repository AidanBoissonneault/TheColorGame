<script setup lang="ts">
import { ref, watch, nextTick } from "vue";
import { useRoom } from "../../composables/useRoom";
const { room, me, command, busy } = useRoom();
const confirming = ref(false);
const confirmationDialog = ref<HTMLElement>();
let previousFocus: HTMLElement | null = null;
watch(confirming, async (open) => {
  if (open) previousFocus = document.activeElement as HTMLElement;
  await nextTick();
  if (open)
    confirmationDialog.value
      ?.querySelector<HTMLElement>('[data-testid="cancel-forfeit"]')
      ?.focus();
  else previousFocus?.focus();
});
function modalKey(event: KeyboardEvent) {
  if (event.key === "Escape") {
    confirming.value = false;
    return;
  }
  if (event.key !== "Tab") return;
  const buttons = [
    ...(confirmationDialog.value?.querySelectorAll<HTMLButtonElement>(
      "button:not(:disabled)",
    ) ?? []),
  ];
  const first = buttons[0];
  const last = buttons.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}
watch(
  () => room.value?.phase,
  (phase) => {
    if (phase === "proof" && room.value?.challenge?.defenderId !== me.value?.id)
      confirming.value = false;
  },
);
async function forfeit() {
  if (await command({ type: "forfeit" })) confirming.value = false;
}
</script>
<template>
<button
          v-if="
            room && room.phase !== 'finished' &&
            !me?.eliminated &&
            (room.phase !== 'proof' || room.challenge?.defenderId === me?.id)
          "
          class="button quiet topbar-forfeit"
          data-testid="forfeit"
          aria-label="Forfeit"
          @click="confirming = true"
        >
          <span>Forfeit</span>
        </button>
      <Teleport to="body"
        ><div
          v-if="confirming && !me?.eliminated"
          class="confirmation-backdrop"
          @click.self="confirming = false"
          @keydown="modalKey"
        >
          <section
            ref="confirmationDialog"
            class="confirmation-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm forfeit"
          >
            <h2>Leave the competition?</h2>
            <p class="muted">You can stay and watch the other players.</p>
            <div class="actions">
              <button
                class="button secondary"
                autofocus
                data-testid="cancel-forfeit"
                @click="confirming = false"
              >
                Keep playing</button
              ><button
                class="button danger"
                data-testid="confirm-forfeit"
                :disabled="busy"
                @click="forfeit"
              >
                Yes, forfeit
              </button>
            </div>
          </section>
        </div></Teleport
      >
</template>


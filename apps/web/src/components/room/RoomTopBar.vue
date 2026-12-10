<script setup lang="ts">
import { computed, ref, watch, nextTick } from "vue";
import { useRoom } from "../../composables/useRoom";
import { useCompactLayout } from "../../composables/useCompactLayout";
import PlayerList from "../lobby/PlayerList.vue";
import PlayerToken from "../lobby/PlayerToken.vue";
const { room, session, me, command, busy } = useRoom();
const compact = useCompactLayout();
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
const actorId = computed(() =>
  room.value?.phase === "proof"
    ? room.value.challenge?.defenderId
    : room.value?.currentPlayerId,
);
const actor = computed(() =>
  room.value?.players.find((player) => player.id === actorId.value),
);
const orderedPlayers = computed(() => {
  if (!room.value) return [];
  const ids = room.value.order;
  const index = ids.indexOf(actorId.value ?? "");
  const order =
    index >= 0 ? [...ids.slice(index), ...ids.slice(0, index)] : ids;
  return room.value.players
    .filter((player) => !player.eliminated)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
});
</script>
<template>
  <Teleport to="#desktop-topbar" :disabled="compact || room?.phase === 'lobby'"
    ><div
      v-if="room"
      class="room-topbar"
      :class="{ 'in-menu': room.phase === 'lobby' }"
      data-testid="room-topbar"
    >
      <details v-if="compact && room.phase !== 'lobby'" class="mobile-options">
        <summary aria-label="Game options">...</summary>
        <div
          class="mobile-options-panel"
          @click="
            ($event.target as Element).closest('button:not(:disabled)') &&
            ($event.currentTarget as Element)
              .closest('details')
              ?.removeAttribute('open')
          "
        >
          <div id="topbar-view"></div>
          <div id="topbar-tools"></div>
        </div>
      </details>
      <details v-if="compact && actor" class="turn-player">
        <summary aria-label="Show turn order">
          <PlayerToken :seat="actor.seat" /><span
            >{{ actor.id === session?.playerId ? "Your turn" : actor.name
            }}<small
              >{{ room.phase === "proof" ? "proving" : "up next" }} ▾</small
            ></span
          >
        </summary>
        <div class="turn-order-popover">
          <h2>Turn order</h2>
          <PlayerList
            :players="orderedPlayers"
            :host-id="room.hostId"
            :my-id="session?.playerId"
            :current-player-id="actorId"
          />
        </div>
      </details>
      <span v-else class="topbar-room"
        >ROOM <b>{{ room.code }}</b></span
      >
      <div id="topbar-timer"></div>
      <div id="topbar-token"></div>
      <div v-if="!compact" id="topbar-tools"></div>
      <Teleport
        v-if="room.phase !== 'lobby'"
        defer
        to="#topbar-tools"
        :disabled="!compact"
        ><button
          v-if="
            room.phase !== 'finished' &&
            !me?.eliminated &&
            (room.phase !== 'proof' || room.challenge?.defenderId === me?.id)
          "
          class="button quiet topbar-forfeit"
          data-testid="forfeit"
          aria-label="Forfeit"
          @click="confirming = true"
        >
          <span>Forfeit</span>
        </button></Teleport
      >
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
    </div></Teleport
  >
</template>

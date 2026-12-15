import { ref, watch, type Ref } from "vue";
import type { Table } from "../game/engine";
import draw from "../assets/audio/draw-card.wav";
import drop from "../assets/audio/drop-card.wav";
import stack from "../assets/audio/card-stack-drop.wav";
import click from "../assets/audio/click-button.wav";

export function useSounds(room: Ref<Table | undefined>) {
  const muted = ref(false);
  function sound(file: string) {
    if (muted.value) return;
    const audio = new Audio(file);
    audio.volume = 0.4;
    void audio.play().catch(() => {});
  }
  watch(
    () => room.value?.phase,
    (phase, old) => {
      if (phase && phase !== old)
        sound(
          phase === "showdown" || phase === "finished"
            ? stack
            : phase === "pick"
              ? drop
              : draw,
        );
    },
  );
  return { muted, playClick: () => sound(click) };
}

import type { Proof } from "../proof";
import { onBeforeUnmount, watch } from "vue";
import type { Piece } from "@byaidan/sdk/board";
import { useRoom } from "./useRoom";
import { publishPreview } from "../services/live-room";
export function useLivePreview(
  active: () => boolean,
  draft: () => { pieces?: Piece[]; proof?: Proof },
) {
  const { room, connection } = useRoom();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = watch(
    () => [draft(), room.value?.revision, connection.value],
    () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (active() && room.value)
          publishPreview({
            type: "preview",
            revision: room.value.revision,
            ...draft(),
          });
      }, 60);
    },
    { deep: true, immediate: true },
  );
  onBeforeUnmount(() => {
    stop();
    clearTimeout(timer);
  });
}

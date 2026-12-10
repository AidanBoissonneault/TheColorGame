import { computed, onMounted, onUnmounted, ref, type Ref } from "vue";

export function useCountdown(deadline: Ref<number | null | undefined>) {
  const now = ref(Date.now());
  let timer: ReturnType<typeof setInterval>;
  onMounted(() => {
    timer = setInterval(() => {
      now.value = Date.now();
    }, 250);
  });
  onUnmounted(() => clearInterval(timer));
  const seconds = computed(() =>
    deadline.value
      ? Math.max(0, Math.ceil((deadline.value - now.value) / 1_000))
      : null,
  );
  return computed(() =>
    seconds.value === null
      ? "—"
      : `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, "0")}`,
  );
}

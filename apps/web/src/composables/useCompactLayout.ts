import { onBeforeUnmount, onMounted, ref } from "vue";

export function useCompactLayout() {
  const compact = ref(
    typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(
        "(max-width: 700px), ((max-height: 500px) and (pointer: coarse))",
      ).matches,
  );
  let query: MediaQueryList | undefined;
  const update = () => {
    if (query) compact.value = query.matches;
  };
  onMounted(() => {
    if (typeof window.matchMedia !== "function") return;
    query = window.matchMedia(
      "(max-width: 700px), ((max-height: 500px) and (pointer: coarse))",
    );
    update();
    query.addEventListener?.("change", update);
  });
  onBeforeUnmount(() => query?.removeEventListener?.("change", update));
  return compact;
}

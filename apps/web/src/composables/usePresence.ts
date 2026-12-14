import { watch, type Ref } from "vue";

export function usePresence(player: Ref<{ username: string } | null>, room = () => "") {
  watch([() => player.value?.username, room], ([username, code], _, cleanup) => {
    if (!username && !code) return;
    function ping() {
      if (!document.hidden)
        void fetch("/api/presence" + (code ? "?room=" + encodeURIComponent(code) : ""), {
          method: "POST",
        }).catch(() => {});
    }
    ping();
    const timer = window.setInterval(ping, 30000);
    document.addEventListener("visibilitychange", ping);
    cleanup(() => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
    });
  }, { immediate: true });
}

import { computed, onMounted, onUnmounted, ref, shallowRef } from "vue";
import {
  ApiError,
  roomClient,
  roomStorage,
  type Session,
} from "@byaidan/sdk/client";
import { action, type Action, type Table } from "../game/engine";
import { createPractice, type PracticeOptions } from "../practice/match";
const client = roomClient<Table, Action>("poker");
const storage = roomStorage("poker");
export function useRoom() {
  const last = storage.readSession();
  const params = new URLSearchParams(location.search);
  const initialCode = (
    params.get("room") ||
    params.get("watch") ||
    ""
  ).toUpperCase();
  const busy = ref(false),
    error = ref(""),
    status = ref("");
  const session = ref<Session | null>(null);
  const room = shallowRef<Table>();
  let local: ReturnType<typeof createPractice> | undefined;
  let disconnect: (() => void) | undefined;
  const me = computed(
    () =>
      room.value?.players.findIndex(
        (p) => p.id === (session.value?.playerId ?? "local"),
      ) ?? -1,
  );
  const host = computed(
    () => session.value?.playerId === room.value?.hostId && !!session.value,
  );
  const lobby = computed(() => room.value?.phase === "lobby");
  const now = ref(Date.now());
  function receive(t: Table) {
    if (!room.value || t.revision >= room.value.revision) room.value = t;
  }
  function connect(s: Session, t: Table) {
    session.value = s;
    if (!s.viewer) storage.storeSession(s);
    history.replaceState(
      null,
      "",
      "/poker?" + (s.viewer ? "watch" : "room") + "=" + s.code,
    );
    receive(t);
    disconnect = client.connectRoom(
      s,
      receive,
      (value) => (status.value = value),
      undefined,
      () => (error.value = "Room expired."),
    );
  }
  async function run(fn: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    try {
      await fn();
    } catch (e) {
      error.value = e instanceof Error ? e.message : "Could not connect.";
    } finally {
      busy.value = false;
    }
  }
  function startAction(config: Table["config"]) {
    const start = action.safeParse({ type: "start", ...config });
    if (!start.success || config.blind > config.chips)
      throw new Error("Check your chips, even big blind and timers.");
    return start.data;
  }
  function startPractice(options: PracticeOptions) {
    return run(async () => {
      startAction(options.config);
      local = createPractice(options, receive);
    });
  }
  function enter(who: string, code?: string) {
    return run(async () => {
      const result =
        code === undefined
          ? await client.createRoom(who)
          : await client.joinRoom(code, who);
      connect(
        {
          code: result.room.code,
          playerId: result.playerId,
          token: result.token,
        },
        result.room,
      );
    });
  }
  function send(a: Action) {
    return run(async () => {
      if (local) local.send(a);
      else if (session.value && room.value) {
        const s = session.value;
        const hand = room.value.hand;
        for (let retry = 0; ; retry++) {
          try {
            receive(
              (await client.sendCommand(s, room.value!.revision, a)).room,
            );
            break;
          } catch (e) {
            if (!(e instanceof ApiError) || e.code !== "STALE_REVISION")
              throw e;
            receive((await client.loadRoom(s)).room);
            if (
              a.type !== "pick" ||
              room.value!.phase !== "pick" ||
              room.value!.hand !== hand ||
              retry >= 7
            )
              throw e;
          }
        }
        if (a.type === "leave") {
          storage.storeSession(null, s.code);
          location.assign("/poker");
        }
      }
    });
  }
  function start(config: Table["config"]) {
    try {
      void send(startAction(config));
    } catch (e) {
      error.value = (e as Error).message;
    }
  }
  let timer: number;
  onMounted(() => {
    timer = window.setInterval(() => {
      now.value = Date.now();
      local?.tick(now.value);
    }, 150);
    if (!initialCode) return;
    void run(async () => {
      if (params.has("watch")) {
        const r = await client.watchRoom(initialCode);
        connect(
          {
            code: r.room.code,
            token: r.token,
            playerId: r.playerId,
            viewer: true,
          },
          r.room,
        );
      } else {
        const s = storage.readSession(initialCode);
        if (s) {
          try {
            connect(s, (await client.loadRoom(s)).room);
          } catch (e) {
            if (e instanceof ApiError && [401, 403, 404].includes(e.status))
              storage.storeSession(null, s.code);
            throw e;
          }
        }
      }
    });
  });
  onUnmounted(() => {
    clearInterval(timer);
    disconnect?.();
  });
  return {
    room,
    session,
    me,
    host,
    lobby,
    now,
    busy,
    error,
    status,
    initialCode,
    resumeCode: params.has("room") ? undefined : last?.code,
    enter,
    startPractice,
    start,
    send,
    ready: () => local?.ready(),
  };
}

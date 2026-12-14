import { computed, ref } from "vue";
import type { Arena, Tile } from "@byaidan/sdk/board";
import type { ClockId } from "@byaidan/sdk/timer";
import type { GameAction, RoomState } from "@byaidan/sdk/room";
import { soloMatch } from "../solo/match";
import type { Bot } from "../solo/bot";
import * as api from "../services/api";
import { readSession, storeSession } from "../services/session";
import { connectRoom, type LivePreview } from "../services/live-room";
import { dispatchCommand } from "../services/setup-command";

const room = ref<RoomState | null>(null);
const watchCode = new URLSearchParams(location.search).get("watch");
const session = ref(watchCode ? null : readSession());
const error = ref("");
const viewerName = ref("");
const busy = ref(false);
const connection = ref("Offline");
const preview = ref<LivePreview | null>(null);
let stopLive: (() => void) | undefined;
let initialized = false;
let solo: ReturnType<typeof soloMatch> | undefined;

function startSolo(bot: Bot, arena: Arena | null | "custom", preset: ClockId, tile: Tile = "square") {
  if (busy.value || room.value) return;
  error.value = "";
  session.value = { code: "LOCAL", playerId: "human", token: "" };
  connection.value = "Solo";
  solo = soloMatch(bot, arena, (next) => {
    room.value = next;
  }, preset, tile);
}

function accept(next: RoomState) {
  if (
    !room.value ||
    room.value.id !== next.id ||
    next.revision >= room.value.revision
  ) {
    if (preview.value?.revision !== next.revision) preview.value = null;
    room.value = next;
  }
}
function attach(response: api.SessionResponse) {
  session.value = {
    code: response.room.code,
    playerId: response.playerId,
    token: response.token,
    ...(response.viewer ? { viewer: true } : {}),
  };
  // Watching from the hub in another tab must preserve an existing player seat.
  const saved = readSession(response.room.code);
  const keepSeat = response.viewer && saved && !saved.viewer;
  if (!keepSeat) storeSession(session.value);
  history.replaceState(null, "", "/color?" + (keepSeat ? "watch=" : "room=") + response.room.code + (location.hash === "#patch-notes" ? location.hash : ""));
  accept(response.room);
  stopLive?.();
  stopLive = connectRoom(
    session.value,
    accept,
    (value) => {
      connection.value = value;
    },
    (value) => {
      if (
        !value ||
        (value.revision === room.value?.revision &&
          value.actorId === room.value?.currentPlayerId)
      )
        preview.value = value;
    },
    () => {
      useRoom().leave();
      error.value = "Room expired. Create or join another room.";
    },
  );
}
async function run(task: () => Promise<void>): Promise<boolean> {
  if (busy.value) return false;
  busy.value = true;
  error.value = "";
  try {
    await task();
    return true;
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : "Something went wrong.";
    if (
      cause instanceof api.ApiError &&
      cause.status === 409 &&
      session.value
    ) {
      try {
        accept((await api.loadRoom(session.value)).room);
      } catch {
        /* Keep the original useful error. */
      }
    }
    return false;
  } finally {
    busy.value = false;
  }
}

export function useRoom() {
  async function restore() {
    if (initialized) return;
    initialized = true;
    if (watchCode) {
      await run(async () => attach(await api.watchRoom(watchCode)));
      return;
    }
    if (!session.value) return;
    await run(async () => {
      const existing = session.value!;
      try {
        const { room } = await api.loadRoom(existing);
        attach({
          room,
          playerId: existing.playerId,
          token: existing.token,
          viewer: existing.viewer,
        });
      } catch (cause) {
        if (
          cause instanceof api.ApiError &&
          [401, 403, 404].includes(cause.status)
        ) {
          storeSession(null, existing.code);
          session.value = null;
        }
        throw cause;
      }
    });
  }
  const command = (action: GameAction) =>
    run(async () => {
      if (!room.value || !session.value) throw new Error("Join a room first.");
      if (session.value.viewer)
        throw new Error("This screen is watching. Join as a player to play.");
      if (solo) return solo.play(action);
      await dispatchCommand(session.value, room.value, action, accept);
    });
  function leave() {
    solo?.stop();
    solo = undefined;
    stopLive?.();
    stopLive = undefined;
    room.value = null;
    if (!session.value?.viewer || readSession(session.value.code)?.viewer)
      storeSession(null, session.value?.code);
    history.replaceState(null, "", "/color");
    session.value = null;
    connection.value = "Offline";
    error.value = "";
  }
  return {
    startSolo,
    room,
    session,
    busy,
    error,
    connection,
    preview,
    me: computed(() =>
      room.value?.players.find(
        (player) => player.id === session.value?.playerId,
      ),
    ),
    isHost: computed(() => room.value?.hostId === session.value?.playerId),
    isMyTurn: computed(
      () => room.value?.currentPlayerId === session.value?.playerId,
    ),
    create: (name: string) =>
      run(async () => {
        attach(await api.createRoom(name));
      }),
    join: (code: string, name: string) =>
      run(async () => {
        const normalized = code.trim().toUpperCase();
        try {
          attach(await api.joinRoom(normalized, name));
        } catch (cause) {
          if (session.value?.viewer || !(cause instanceof api.ApiError) ||
              !["ROOM_STARTED", "ROOM_FULL"].includes(cause.code)) throw cause;
          viewerName.value = name;
          attach(await api.watchRoom(normalized));
        }
      }),
    viewerName,
    watchRoom: (code: string) =>
      run(async () => {
        viewerName.value = "";
        attach(await api.watchRoom(code.trim().toUpperCase()));
      }),
    command,
    restore,
    leave,
  };
}

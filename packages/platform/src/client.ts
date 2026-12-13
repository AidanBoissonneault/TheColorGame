import {
  playerNameSchema,
  roomCodeSchema,
  type BaseRoom,
  type GameId,
} from "./contracts";
import { createCommandId } from "./command-id";

export interface Session {
  code: string;
  playerId: string;
  token: string;
  viewer?: boolean;
}
export interface SessionResponse<RoomState> {
  room: RoomState;
  playerId: string;
  token: string;
  viewer?: boolean;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  method: string,
  body?: unknown,
  token?: string,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = (await response.json()) as T & {
    error?: string;
    code?: string;
  };
  if (!response.ok)
    throw new ApiError(
      result.error ?? "The server could not complete that action.",
      result.code ?? "REQUEST_FAILED",
      response.status,
    );
  return result;
}

function validateText(
  schema: typeof playerNameSchema | typeof roomCodeSchema,
  value: string,
): string {
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new Error(parsed.error.issues[0]?.message ?? "Check your input.");
  return parsed.data;
}
export interface ReplayEvent<RoomState, GameAction> {
  revision: number;
  actorId: string | null;
  type: string;
  action: GameAction | { type: "join" | "created" | "deadline" };
  room: RoomState;
  createdAt: number;
}

export function roomClient<
  RoomState extends BaseRoom,
  GameAction,
  LivePreview = never,
>(game: GameId) {
  const base = "/v1/games/" + game + "/rooms";
  const createRoom = (name: string) =>
    request<SessionResponse<RoomState>>(base, "POST", {
      name: validateText(playerNameSchema, name),
    });
  const joinRoom = (code: string, name: string) =>
    request<SessionResponse<RoomState>>(
      `${base}/${encodeURIComponent(validateText(roomCodeSchema, code))}/join`,
      "POST",
      { name: validateText(playerNameSchema, name) },
    );
  const watchRoom = (code: string) =>
    request<SessionResponse<RoomState>>(
      `${base}/${encodeURIComponent(validateText(roomCodeSchema, code))}/watch`,
      "POST",
      {},
    );
  const loadRoom = (session: Session) =>
    request<{ room: RoomState }>(
      `${base}/${encodeURIComponent(session.code)}`,
      "GET",
      undefined,
      session.token,
    );
  const createTicket = (session: Session) =>
    request<{ ticket: string }>(
      `${base}/${encodeURIComponent(session.code)}/ticket`,
      "POST",
      {},
      session.token,
    );
  async function sendCommand(
    session: Session,
    revision: number,
    action: GameAction,
    commandId: string = createCommandId(),
  ): Promise<{ room: RoomState }> {
    const path = `${base}/${encodeURIComponent(session.code)}/commands`;
    const payload = { commandId, expectedRevision: revision, action };
    try {
      return await request<{ room: RoomState }>(
        path,
        "POST",
        payload,
        session.token,
      );
    } catch (cause) {
      // A lost response may follow a successful commit. Reuse the same receipt ID.
      if (cause instanceof TypeError)
        return request<{ room: RoomState }>(
          path,
          "POST",
          payload,
          session.token,
        );
      throw cause;
    }
  }

  const loadEvents = (session: Session, after = -1) =>
    request<{
      events: ReplayEvent<RoomState, GameAction>[];
      nextAfter: number | null;
    }>(
      `${base}/${encodeURIComponent(session.code)}/events?after=${after}&limit=25`,
      "GET",
      undefined,
      session.token,
    );
  let sendPreview: ((preview: LivePreview) => void) | undefined;
  function publishPreview(preview: LivePreview) {
    sendPreview?.(preview);
  }
  function connectRoom(
    session: Session,
    onRoom: (room: RoomState) => void,
    onStatus: (status: string) => void,
    onPreview: (preview: LivePreview | null) => void = () => {},
    onExpired: () => void = () => {},
  ): () => void {
    let socket: WebSocket | undefined;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let latestPreview: LivePreview | undefined;
    let receivedActor: string | undefined;
    const reconnect = () => {
      if (stopped) return;
      onStatus("Reconnecting");
      retry = setTimeout(
        () => {
          void connect();
        },
        Math.min(1_000 * 2 ** attempts++, 10_000),
      );
    };
    async function connect() {
      try {
        onStatus("Connecting");
        const { ticket } = await createTicket(session);
        if (stopped) return;
        const protocol = location.protocol === "https:" ? "wss:" : "ws:";
        socket = new WebSocket(
          `${protocol}//${location.host}/api${base}/${encodeURIComponent(session.code)}/ws?ticket=${encodeURIComponent(ticket)}`,
        );
        sendPreview = (preview) => {
          latestPreview = preview;
          if (socket?.readyState === WebSocket.OPEN)
            socket.send(JSON.stringify(preview));
        };
        socket.onopen = () => {
          attempts = 0;
          onStatus("Live");
          void loadRoom(session)
            .then(({ room }) => {
              if (!stopped) onRoom(room);
            })
            .catch(() => {});
        };
        socket.onmessage = ({ data }) => {
          if (stopped) return;
          try {
            const message = JSON.parse(String(data));
            if (message.type === "state" && message.room) onRoom(message.room);
            else if (message.type === "preview") {
              receivedActor = message.actorId;
              onPreview(message);
            } else if (message.type === "preview-request" && latestPreview)
              sendPreview?.(latestPreview);
            else if (
              message.type === "preview-reset" &&
              receivedActor === message.actorId
            )
              onPreview(null);
          } catch {
            /* Malformed frames never replace state. */
          }
        };
        socket.onerror = () => {
          socket?.close();
        };
        socket.onclose = (event) => {
          if (stopped) return;
          if (event.code === 4001) return onExpired();
          onPreview(null);
          reconnect();
        };
      } catch (error) {
        if (
          !stopped &&
          error instanceof ApiError &&
          [401, 403, 404].includes(error.status)
        )
          return onExpired();
        reconnect();
      }
    }
    let lastInput = 0;
    function activity(event: Event) {
      if (
        !event.isTrusted ||
        socket?.readyState !== WebSocket.OPEN ||
        Date.now() - lastInput < 15_000
      )
        return;
      lastInput = Date.now();
      socket.send("activity");
    }
    if (!session.viewer) {
      window.addEventListener("pointerdown", activity);
      window.addEventListener("keydown", activity);
    }
    void connect();
    return () => {
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
      stopped = true;
      sendPreview = undefined;
      clearTimeout(retry);
      socket?.close();
      onPreview(null);
    };
  }

  return {
    createRoom,
    joinRoom,
    watchRoom,
    loadRoom,
    createTicket,
    sendCommand,
    loadEvents,
    connectRoom,
    publishPreview,
  };
}

export function roomStorage(game: GameId) {
  const prefix = "games.v1." + game + ".";
  const last = prefix + "last";
  const legacy = "color-link.session.v1";
  function readSession(code?: string): Session | null {
    try {
      const key = code || localStorage.getItem(last);
      const raw =
        (key && localStorage.getItem(prefix + key)) ||
        (game === "color" && localStorage.getItem(legacy));
      if (!raw) return null;
      const value = JSON.parse(raw);
      if (
        typeof value?.token === "string" &&
        typeof value.playerId === "string" &&
        typeof value.code === "string" &&
        /^[A-Z]{3}$/.test(value.code) &&
        (!code || value.code === code)
      )
        return value;
    } catch {
      /* Continue as a guest when storage is unavailable. */
    }
    return null;
  }
  function storeSession(value: Session | null, code?: string) {
    try {
      const key = value?.code || code || localStorage.getItem(last);
      if (value) {
        localStorage.setItem(prefix + value.code, JSON.stringify(value));
        localStorage.setItem(last, value.code);
      } else if (key) {
        localStorage.removeItem(prefix + key);
        if (key === localStorage.getItem(last)) localStorage.removeItem(last);
      }
      if (game === "color") localStorage.removeItem(legacy);
    } catch {
      /* The current tab can play without storage. */
    }
  }
  return { readSession, storeSession };
}

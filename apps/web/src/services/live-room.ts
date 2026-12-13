import type { RoomState, Piece, Proof } from "@color-link/shared";
import { ApiError, createTicket, loadRoom, type Session } from "./api";

export interface LivePreview {
  type: "preview";
  revision: number;
  actorId?: string;
  pieces?: Piece[];
  proof?: Proof;
}
let sendPreview: ((preview: LivePreview) => void) | undefined;
export function publishPreview(preview: LivePreview) {
  sendPreview?.(preview);
}
export function connectRoom(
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
        `${protocol}//${location.host}/api/rooms/${session.code}/ws?ticket=${encodeURIComponent(ticket)}`,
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

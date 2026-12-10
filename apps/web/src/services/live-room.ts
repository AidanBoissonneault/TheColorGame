import type { RoomState, Piece, Proof } from "@color-link/shared";
import { createTicket, loadRoom, type Session } from "./api";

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
      socket.onclose = () => {
        onPreview(null);
        reconnect();
      };
    } catch {
      reconnect();
    }
  }
  void connect();
  return () => {
    stopped = true;
    sendPreview = undefined;
    clearTimeout(retry);
    socket?.close();
    onPreview(null);
  };
}

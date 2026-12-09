import type { RoomState } from '@color-link/shared';
import { createTicket, loadRoom, type Session } from './api';

export function connectRoom(session: Session, onRoom: (room: RoomState) => void, onStatus: (status: string) => void): () => void {
  let socket: WebSocket | undefined;
  let stopped = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let attempts = 0;
  const reconnect = () => {
    if (stopped) return;
    onStatus('Reconnecting');
    retry = setTimeout(() => { void connect(); }, Math.min(1_000 * 2 ** attempts++, 10_000));
  };
  async function connect() {
    try {
      onStatus('Connecting');
      const { ticket } = await createTicket(session);
      if (stopped) return;
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(`${protocol}//${location.host}/api/rooms/${session.code}/ws?ticket=${encodeURIComponent(ticket)}`);
      socket.onopen = () => { attempts = 0; onStatus('Live'); void loadRoom(session).then(({ room }) => { if (!stopped) onRoom(room); }).catch(() => {}); };
      socket.onmessage = ({ data }) => {
        try { const message = JSON.parse(String(data)) as { type: string; room?: RoomState }; if (message.type === 'state' && message.room) onRoom(message.room); } catch { /* Malformed frames never replace state. */ }
      };
      socket.onerror = () => { socket?.close(); };
      socket.onclose = reconnect;
    } catch { reconnect(); }
  }
  void connect();
  return () => { stopped = true; clearTimeout(retry); socket?.close(); };
}

import { computed, ref } from 'vue';
import type { GameAction, RoomState } from '@color-link/shared';
import * as api from '../services/api';
import { readSession, storeSession } from '../services/session';
import { connectRoom } from '../services/live-room';
import { dispatchCommand } from '../services/setup-command';

const room = ref<RoomState | null>(null);
const session = ref(readSession());
const error = ref('');
const busy = ref(false);
const connection = ref('Offline');
let stopLive: (() => void) | undefined;
let initialized = false;

function accept(next: RoomState) {
  if (!room.value || room.value.id !== next.id || next.revision >= room.value.revision) room.value = next;
}
function attach(response: api.SessionResponse) {
  session.value = { code: response.room.code, playerId: response.playerId, token: response.token };
  storeSession(session.value);
  accept(response.room);
  stopLive?.();
  stopLive = connectRoom(session.value, accept, value => { connection.value = value; });
}
async function run(task: () => Promise<void>): Promise<boolean> {
  if (busy.value) return false;
  busy.value = true;
  error.value = '';
  try { await task(); return true; }
  catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Something went wrong.';
    if (cause instanceof api.ApiError && cause.status === 409 && session.value) {
      try { accept((await api.loadRoom(session.value)).room); } catch { /* Keep the original useful error. */ }
    }
    return false;
  } finally { busy.value = false; }
}

export function useRoom() {
  async function restore() {
    if (initialized) return;
    initialized = true;
    if (!session.value) return;
    await run(async () => {
      const existing = session.value!;
      try { const { room } = await api.loadRoom(existing); attach({ room, playerId: existing.playerId, token: existing.token }); }
      catch (cause) { if (cause instanceof api.ApiError && [401, 403, 404].includes(cause.status)) { storeSession(null); session.value = null; } throw cause; }
    });
  }
  const command = (action: GameAction) => run(async () => {
    if (!room.value || !session.value) throw new Error('Join a room first.');
    await dispatchCommand(session.value, room.value, action, accept);
  });
  function leave() {
    stopLive?.(); stopLive = undefined; room.value = null; session.value = null; storeSession(null); connection.value = 'Offline'; error.value = '';
  }
  return {
    room, session, busy, error, connection,
    me: computed(() => room.value?.players.find(player => player.id === session.value?.playerId)),
    isHost: computed(() => room.value?.hostId === session.value?.playerId),
    isMyTurn: computed(() => room.value?.currentPlayerId === session.value?.playerId),
    create: (name: string) => run(async () => { attach(await api.createRoom(name)); }),
    join: (code: string, name: string) => run(async () => { attach(await api.joinRoom(code.trim().toUpperCase(), name)); }),
    command, restore, leave,
  };
}

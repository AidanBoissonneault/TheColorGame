import { env, exports } from 'cloudflare:workers';
import { applyD1Migrations, evictDurableObject, type D1Migration } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSquareArena, type Arena, type GameAction, type RoomState } from '@color-link/shared';

declare global {
  namespace Cloudflare {
    interface Env { TEST_MIGRATIONS: D1Migration[] }
  }
}

interface Session { room: RoomState; playerId: string; token: string }
const request = (path: string, method = 'GET', body?: unknown, token?: string) => exports.default.fetch(`https://game.test/api${path}`, {
  method,
  headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
async function create(name = 'Host'): Promise<Session> {
  const response = await request('/rooms', 'POST', { name });
  expect(response.status).toBe(201);
  return response.json();
}
async function join(host: Session, name = 'Guest'): Promise<Session> {
  const response = await request(`/rooms/${host.room.code}/join`, 'POST', { name });
  expect(response.status).toBe(201);
  return response.json();
}
async function snapshot(session: Session): Promise<RoomState> {
  const response = await request(`/rooms/${session.room.code}`, 'GET', undefined, session.token);
  expect(response.status).toBe(200);
  return (await response.json() as { room: RoomState }).room;
}
async function command(session: Session, action: GameAction): Promise<RoomState> {
  const state = await snapshot(session);
  const response = await request(`/rooms/${state.code}/commands`, 'POST', {
    commandId: crypto.randomUUID(), expectedRevision: state.revision, action,
  }, session.token);
  expect(response.status, JSON.stringify(await response.clone().json())).toBe(200);
  return (await response.json() as { room: RoomState }).room;
}
async function playing(arena: Arena | null = null) {
  const host = await create();
  const guest = await join(host);
  await command(host, { type: 'ready', ready: true });
  await command(guest, { type: 'ready', ready: true });
  await command(host, { type: 'start' });
  await command(host, { type: 'submit_arena', arena });
  const selected = await command(guest, { type: 'submit_arena', arena: null });
  const chooser = selected.chooserId === host.playerId ? host : guest;
  const state = await command(chooser, { type: 'choose_order', firstPlayerId: host.playerId });
  return { host, guest, state };
}

beforeAll(async () => { await applyD1Migrations(env.DB, env.TEST_MIGRATIONS); });

describe('Worker, room coordinator and D1', () => {
  it('validates names and requires authentication', async () => {
    expect((await request('/rooms', 'POST', { name: ' ' })).status).toBe(400);
    const host = await create();
    expect((await request(`/rooms/${host.room.code}`)).status).toBe(401);
    expect((await request(`/rooms/${host.room.code}`, 'GET', undefined, 'wrong')).status).toBe(401);
  });

  it('isolates rooms and rejects non-host starts', async () => {
    const host = await create();
    const guest = await join(host);
    const unrelated = await create('Other room');
    expect((await request(`/rooms/${host.room.code}`, 'GET', undefined, unrelated.token)).status).toBe(401);
    const response = await request(`/rooms/${host.room.code}/commands`, 'POST', {
      commandId: crypto.randomUUID(), expectedRevision: (await snapshot(host)).revision, action: { type: 'start' },
    }, guest.token);
    expect(response.status).toBe(400);
    expect((await snapshot(host)).phase).toBe('lobby');
  });

  it('generates all-skip square arenas and persists selection across eviction', async () => {
    const { host, state } = await playing();
    expect(state.arena!.width).toBeGreaterThan(8);
    expect(state.arena!.width).toBeLessThanOrEqual(32);
    expect(state.arena!.height).toBe(state.arena!.width);
    await evictDurableObject(env.ROOMS.getByName(state.id));
    expect(await snapshot(host)).toEqual(state);
    const cells = await env.DB.prepare('SELECT COUNT(*) AS count FROM round_cells WHERE round_id=?').bind(state.id).first<{count:number}>();
    expect(cells!.count).toBe(state.arena!.cells.length);
  });

  it('preserves a custom arena and validates off-map placements server-side', async () => {
    const arena = createSquareArena(9, 'A corner missing');
    arena.cells = arena.cells.filter(cell => cell.x !== 8 || cell.y !== 8);
    const { host, guest, state } = await playing(arena);
    expect(state.arena).toEqual(arena);
    expect(state.chooserId).toBe(guest.playerId);
    const response = await request(`/rooms/${state.code}/commands`, 'POST', {
      commandId: crypto.randomUUID(), expectedRevision: state.revision,
      action: { type: 'place', pieces: [{ x: 8, y: 8, color: 'A' }] },
    }, host.token);
    expect(response.status).toBe(400);
    expect((await snapshot(host)).revision).toBe(state.revision);
    expect((await snapshot(host)).pieces).toEqual([]);
  });

  it('deduplicates retries, rejects changed payloads and rolls back stale turns', async () => {
    const { host, state } = await playing(createSquareArena(9));
    const body = { commandId: crypto.randomUUID(), expectedRevision: state.revision, action: { type: 'place', pieces: [{ x: 0, y: 0, color: 'A' }] } };
    const send = (payload: unknown) => request(`/rooms/${state.code}/commands`, 'POST', payload, host.token);
    expect((await send(body)).status).toBe(200);
    expect((await send(body)).status).toBe(200);
    expect((await send({ ...body, action: { type: 'forfeit' } })).status).toBe(409);
    expect((await send({ ...body, commandId: crypto.randomUUID() })).status).toBe(409);
    const current = await snapshot(host);
    expect(current.revision).toBe(state.revision + 1);
    expect(current.pieces).toHaveLength(1);
    const pieces = await env.DB.prepare('SELECT COUNT(*) AS count FROM round_pieces WHERE round_id=?').bind(state.id).first<{count:number}>();
    expect(pieces!.count).toBe(1);
  });

  it('serializes concurrent actions against the same revision', async () => {
    const { host, state } = await playing(createSquareArena(9));
    const results = await Promise.all([0, 1].map(x => request(`/rooms/${state.code}/commands`, 'POST', {
      commandId: crypto.randomUUID(), expectedRevision: state.revision, action: { type: 'place', pieces: [{ x, y: 0, color: 'A' }] },
    }, host.token)));
    expect(results.map(result => result.status).sort()).toEqual([200, 409]);
    expect((await snapshot(host)).pieces).toHaveLength(1);
  });

  it('accepts proof and persists elimination, proof paths and winner', async () => {
    const arena = createSquareArena(9);
    arena.pieces = [{ x: 0, y: 0, color: 'A' }, { x: 5, y: 0, color: 'A' }];
    const { host, guest } = await playing(arena);
    await command(host, { type: 'place', pieces: [{ x: 0, y: 1, color: 'B' }] });
    await command(guest, { type: 'challenge' });
    const state = await command(host, { type: 'submit_proof', proof: {
      partners: [{ x: 5, y: 1, color: 'B' }],
      paths: ['A', 'B'].map((color, y) => ({ color, cells: Array.from({ length: 6 }, (_, x) => ({ x, y })) })),
    } });
    expect(state.phase).toBe('finished');
    expect(state.winnerId).toBe(host.playerId);
    const round = await env.DB.prepare('SELECT winner_id FROM rounds WHERE id=?').bind(state.id).first<{winner_id:string}>();
    expect(round!.winner_id).toBe(host.playerId);
    const events = await env.DB.prepare('SELECT COUNT(*) AS count FROM round_events WHERE room_id=?').bind(state.id).first<{count:number}>();
    expect(events!.count).toBeGreaterThan(5);
  });

  it('uses single-use WebSocket tickets', async () => {
    const host = await create();
    const ticketResponse = await request(`/rooms/${host.room.code}/ticket`, 'POST', {}, host.token);
    const { ticket } = await ticketResponse.json() as {ticket:string};
    const open = () => exports.default.fetch(`https://game.test/api/rooms/${host.room.code}/ws?ticket=${ticket}`, { headers: { upgrade: 'websocket', origin: 'https://game.test' } });
    const first = await open();
    expect(first.status).toBe(101);
    const socket = first.webSocket!;
    socket.accept();
    expect((await open()).status).toBe(401);
    socket.close(1000);
  });

  it('supports a full eight-player lobby and persists elimination until one survivor', async () => {
    const host = await create('Player 1');
    const participants = [host];
    for (let index = 2; index <= 8; index++) participants.push(await join(host, `Player ${index}`));
    const overflow = await request(`/rooms/${host.room.code}/join`, 'POST', { name: 'Ninth player' });
    expect(overflow.status).toBe(409);
    for (const player of participants) await command(player, { type: 'ready', ready: true });
    await command(host, { type: 'start' });
    let state = await snapshot(host);
    for (const player of participants) state = await command(player, { type: 'submit_arena', arena: null });
    const chooser = participants.find(player => player.playerId === state.chooserId)!;
    state = await command(chooser, { type: 'choose_order', firstPlayerId: host.playerId });
    expect(state.order).toEqual(participants.map(player => player.playerId));
    for (let eliminated = 0; eliminated < 7; eliminated++) {
      const current = participants.find(player => player.playerId === state.currentPlayerId)!;
      state = await command(current, { type: 'forfeit' });
      expect(state.players.filter(player => player.eliminated)).toHaveLength(eliminated + 1);
      expect(state.phase).toBe(eliminated === 6 ? 'finished' : 'recovery');
      expect(state.winnerId).toBe(eliminated === 6 ? participants[7]!.playerId : null);
    }
    const saved = await env.DB.prepare('SELECT COUNT(*) AS count FROM room_players WHERE room_id=? AND eliminated=1')
      .bind(state.id).first<{count:number}>();
    expect(saved!.count).toBe(7);
    expect(await snapshot(participants[7]!)).toEqual(state);
  });
});

import { hash, sessionToken } from '../lib/crypto';
import { HttpError } from '../lib/errors';

export async function issueTicket(db: D1Database, roomId: string, playerId: string): Promise<string> {
  const ticket = sessionToken();
  await db.batch([
    db.prepare('DELETE FROM websocket_tickets WHERE expires_at < ?').bind(Date.now()),
    db.prepare('INSERT INTO websocket_tickets(ticket_hash,room_id,player_id,expires_at) VALUES (?,?,?,?)')
      .bind(await hash(ticket), roomId, playerId, Date.now() + 30_000),
  ]);
  return ticket;
}

export async function consumeTicket(db: D1Database, roomId: string, ticket: string): Promise<string> {
  if (!/^[a-f0-9]{64}$/.test(ticket)) throw new HttpError(401, 'INVALID_TICKET', 'Reconnect to the room to open a live connection.');
  const record = await db.prepare(
    'DELETE FROM websocket_tickets WHERE ticket_hash = ? AND room_id = ? AND expires_at > ? RETURNING player_id',
  ).bind(await hash(ticket), roomId, Date.now()).first<{ player_id: string }>();
  if (!record) throw new HttpError(401, 'INVALID_TICKET', 'The live connection ticket has expired.');
  return record.player_id;
}

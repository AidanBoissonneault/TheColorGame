import { HttpError } from '../lib/errors';
import { hash } from '../lib/crypto';

export async function authenticate(db: D1Database, request: Request, roomId: string): Promise<string> {
  const header = request.headers.get('authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7) : '';
  if (!/^[a-f0-9]{64}$/.test(token)) throw new HttpError(401, 'UNAUTHENTICATED', 'Join the room to play.');
  const session = await db.prepare(
    'SELECT player_id FROM sessions WHERE token_hash = ? AND room_id = ? AND expires_at > ?',
  ).bind(await hash(token), roomId, Date.now()).first<{ player_id: string }>();
  if (!session) throw new HttpError(401, 'SESSION_EXPIRED', 'Your session has expired.');
  return session.player_id;
}

export function sessionStatement(db: D1Database, roomId: string, playerId: string, tokenHash: string, now: number): D1PreparedStatement {
  return db.prepare('INSERT INTO sessions(token_hash,room_id,player_id,expires_at) VALUES (?,?,?,?)')
    .bind(tokenHash, roomId, playerId, now + 7 * 24 * 60 * 60 * 1000);
}

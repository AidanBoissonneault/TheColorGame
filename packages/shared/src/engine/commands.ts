import { ensure } from '../errors';
import { gameActionSchema } from '../schemas';
import type { GameAction, RandomInt, RoomState } from '../types';
import { eliminatePlayer, forfeitPlayer } from './elimination';
import { applyPlayAction } from './play';
import { secureRandomInt } from './selection';
import { applySetupAction } from './setup';

export function applyCommand(state: RoomState, actorId: string, action: GameAction, now: number, randomInt: RandomInt = secureRandomInt): RoomState {
  const parsed = gameActionSchema.safeParse(action);
  ensure(parsed.success, 'INVALID_ACTION', parsed.success ? '' : (parsed.error.issues[0]?.message ?? 'Invalid action.'));
  const actor = state.players.find((player) => player.id === actorId);
  ensure(actor, 'NOT_A_PLAYER', 'Join this room before playing.');
  ensure(!actor.eliminated, 'ELIMINATED', 'You have been eliminated.');
  ensure(state.phase !== 'finished', 'GAME_FINISHED', 'This game has finished.');
  ensure(state.deadline === null || now < state.deadline, 'TURN_EXPIRED', 'The server deadline for this turn has elapsed.');
  const next = structuredClone(state);
  if (parsed.data.type === 'forfeit') forfeitPlayer(next, actorId, now, randomInt);
  else if (!applySetupAction(next, actorId, parsed.data, now, randomInt)) applyPlayAction(next, actorId, parsed.data, now);
  next.revision++;
  return next;
}

export function expireTurn(state: RoomState, now: number): RoomState {
  if (state.deadline === null || now < state.deadline || state.phase === 'finished') return state;
  if (!['playing', 'proof', 'recovery'].includes(state.phase) || !state.currentPlayerId) return state;
  const next = structuredClone(state);
  const loser = next.currentPlayerId!;
  const anchor = next.challenge?.challengerId ?? loser;
  eliminatePlayer(next, loser, now, anchor);
  next.revision++;
  return next;
}

import { createSquareArena } from '../geometry';
import { ensure } from '../errors';
import type { RandomInt, RoomState } from '../types';
import { activePlayers } from './state';

export function secureRandomInt(maxExclusive: number): number {
  ensure(Number.isInteger(maxExclusive) && maxExclusive > 0, 'INVALID_RANDOM_RANGE', 'Random range must be positive.');
  const range = 0x100000000;
  const ceiling = range - range % maxExclusive;
  const buffer = new Uint32Array(1);
  do { crypto.getRandomValues(buffer); } while (buffer[0]! >= ceiling);
  return buffer[0]! % maxExclusive;
}

export function selectArena(state: RoomState, randomInt: RandomInt): void {
  const players = activePlayers(state);
  ensure(players.every((player) => Object.hasOwn(state.submissions, player.id)), 'MISSING_SUBMISSION', 'Every player must submit an arena or skip.');
  const submitted = players.filter((player) => state.submissions[player.id] !== null);
  const skipped = players.filter((player) => state.submissions[player.id] === null);
  if (submitted.length === 0) {
    state.arena = createSquareArena(9 + randomInt(24));
    state.chooserId = players[randomInt(players.length)]!.id;
  } else {
    const owner = submitted.length === 1 ? submitted[0]! : submitted[randomInt(submitted.length)]!;
    state.arena = structuredClone(state.submissions[owner.id]!);
    const eligible = submitted.length === 1 ? skipped : players.filter((player) => player.id !== owner.id);
    state.chooserId = eligible.length === 1 ? eligible[0]!.id : eligible[randomInt(eligible.length)]!.id;
  }
  state.pieces = structuredClone(state.arena.pieces);
  state.phase = 'order_choice';
}

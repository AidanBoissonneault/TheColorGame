import { TURN_DURATION_MS } from '../constants';
import type { RandomInt, RoomState } from '../types';
import { replaceChooser, selectArena } from './selection';
import { activePlayers, nextActivePlayer } from './state';

function finishRoom(state: RoomState, winnerId: string | null): void {
  state.phase = 'finished';
  state.winnerId = winnerId;
  state.currentPlayerId = null;
  state.chooserId = null;
  state.deadline = null;
  state.challenge = null;
  state.proof = null;
}

/** A challenge's next seat is anchored after its challenger, even if the defender loses. */
export function eliminatePlayer(state: RoomState, loserId: string, now: number, anchorId: string): void {
  const player = state.players.find((candidate) => candidate.id === loserId);
  if (!player || player.eliminated) return;
  player.eliminated = true;
  const remaining = activePlayers(state);
  if (remaining.length <= 1) {
    finishRoom(state, remaining[0]?.id ?? null);
    return;
  }
  state.currentPlayerId = nextActivePlayer(state, anchorId);
  state.previousPlayerId = null;
  state.challenge = null;
  state.proof = null;
  state.phase = state.initialPlayerCount > 2 ? 'recovery' : 'playing';
  state.turnNumber = Math.max(1, state.turnNumber);
  state.deadline = now + TURN_DURATION_MS;
}

export function forfeitPlayer(state: RoomState, actorId: string, now: number, randomInt: RandomInt): void {
  const challenge = state.challenge;
  const phase = state.phase;
  const isUninvolvedProofPlayer = phase === 'proof' && challenge
    && actorId !== challenge.challengerId && actorId !== challenge.defenderId;

  const player = state.players.find((candidate) => candidate.id === actorId)!;

  if (phase === 'lobby') {
    player.eliminated = true;
    const remaining = activePlayers(state).sort((a, b) => a.seat - b.seat);
    if (remaining[0]) state.hostId = remaining[0].id;
    return;
  }

  if (phase === 'arena_submission') {
    player.eliminated = true;
    const remaining = activePlayers(state);
    if (remaining.length <= 1) {
      finishRoom(state, remaining[0]?.id ?? null);
      return;
    }
    if (remaining.every((candidate) => Object.hasOwn(state.submissions, candidate.id))) selectArena(state, randomInt);
    return;
  }
  if (phase === 'order_choice') {
    player.eliminated = true;
    const remaining = activePlayers(state);
    if (remaining.length <= 1) {
      finishRoom(state, remaining[0]?.id ?? null);
      return;
    }
    if (actorId === state.chooserId) replaceChooser(state, randomInt);
    return;
  }
  if (isUninvolvedProofPlayer) {
    // Do not cancel or extend another pair's in-progress proof when a third player leaves.
    player.eliminated = true;
    const remaining = activePlayers(state);
    if (remaining.length <= 1) finishRoom(state, remaining[0]?.id ?? null);
    return;
  }

  if (phase === 'proof') {
    eliminatePlayer(state, actorId, now, challenge?.challengerId ?? state.currentPlayerId ?? actorId);
    return;
  }
  if ((phase === 'playing' || phase === 'recovery') && actorId === state.currentPlayerId) {
    eliminatePlayer(state, actorId, now, actorId);
    return;
  }
  if (phase === 'playing' || phase === 'recovery') {
    player.eliminated = true;
    const remaining = activePlayers(state);
    if (remaining.length <= 1) finishRoom(state, remaining[0]?.id ?? null);
  }
  // An off-turn player leaving does not consume the active turn or its deadline.
}

import { TURN_DURATION_MS } from '../constants';
import type { RoomState } from '../types';
import { activePlayers, nextActivePlayer } from './state';

/** A challenge's next seat is anchored after its challenger, even if the defender loses. */
export function eliminatePlayer(state: RoomState, loserId: string, now: number, anchorId: string): void {
  const player = state.players.find((candidate) => candidate.id === loserId);
  if (!player || player.eliminated) return;
  player.eliminated = true;
  const remaining = activePlayers(state);
  if (remaining.length === 1) {
    state.phase = 'finished';
    state.winnerId = remaining[0]!.id;
    state.currentPlayerId = null;
    state.deadline = null;
    state.challenge = null;
    state.proof = null;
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

export function forfeitPlayer(state: RoomState, actorId: string, now: number): void {
  const challenge = state.challenge;
  const isUninvolvedProofPlayer = state.phase === 'proof' && challenge
    && actorId !== challenge.challengerId && actorId !== challenge.defenderId;
  if (isUninvolvedProofPlayer) {
    // Do not cancel or extend another pair's in-progress proof when a third player leaves.
    state.players.find((player) => player.id === actorId)!.eliminated = true;
    return;
  }
  const anchor = challenge?.challengerId ?? state.currentPlayerId ?? actorId;
  if (state.phase !== 'proof' && actorId !== state.currentPlayerId) {
    state.players.find((player) => player.id === actorId)!.eliminated = true;
    const remaining = activePlayers(state);
    if (remaining.length === 1) {
      state.phase = 'finished';
      state.winnerId = remaining[0]!.id;
      state.currentPlayerId = null;
      state.deadline = null;
      state.challenge = null;
      state.proof = null;
    } else {
      // The current turn has not been consumed; grant its player recovery without refreshing the clock.
      state.phase = 'recovery';
      state.previousPlayerId = null;
      state.turnNumber = Math.max(1, state.turnNumber);
    }
    return;
  }
  eliminatePlayer(state, actorId, now, anchor);
}

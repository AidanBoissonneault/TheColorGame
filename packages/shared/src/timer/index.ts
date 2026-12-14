export const TURN_DURATION_MS = 3 * 60 * 1000;
export const PROOF_DURATION_MS = 5 * 60 * 1000;
export const MIN_TIMER_SECONDS = 10;
export const MAX_TIMER_SECONDS = 3600;

export interface ClockState {
  currentPlayerId: string | null;
  deadline: number | null;
  timers?: Timers;
  remainingMs?: Record<string, number>;
}

export const clockIds = [
  "classic",
  "bullet",
  "bulletPlus",
  "blitz",
  "blitzPlus",
  "rapid",
  "rapidPlus",
] as const;
export type ClockId = (typeof clockIds)[number];
export type Timers = {
  turnSeconds: number;
  proofSeconds: number;
  incrementSeconds?: number;
};
export const clocks: Record<
  ClockId,
  Timers & { label: string; group: string }
> = {
  classic: {
    group: "Classic",
    label: "3 min / turn",
    turnSeconds: 180,
    proofSeconds: 300,
  },
  bullet: {
    group: "Bullet",
    label: "1 min",
    turnSeconds: 60,
    incrementSeconds: 0,
    proofSeconds: 30,
  },
  bulletPlus: {
    group: "Bullet",
    label: "2 + 1",
    turnSeconds: 120,
    incrementSeconds: 1,
    proofSeconds: 30,
  },
  blitz: {
    group: "Blitz",
    label: "3 min",
    turnSeconds: 180,
    incrementSeconds: 0,
    proofSeconds: 90,
  },
  blitzPlus: {
    group: "Blitz",
    label: "5 + 3",
    turnSeconds: 300,
    incrementSeconds: 3,
    proofSeconds: 90,
  },
  rapid: {
    group: "Rapid",
    label: "10 min",
    turnSeconds: 600,
    incrementSeconds: 0,
    proofSeconds: 300,
  },
  rapidPlus: {
    group: "Rapid",
    label: "15 + 10",
    turnSeconds: 900,
    incrementSeconds: 10,
    proofSeconds: 300,
  },
};
export function clockId(t?: Timers) {
  return (
    clockIds.find(
      (id) =>
        clocks[id].turnSeconds === t?.turnSeconds &&
        clocks[id].incrementSeconds === t?.incrementSeconds,
    ) ?? "classic"
  );
}
export function pauseClock(state: ClockState, now: number, completed: boolean) {
  const increment = state.timers?.incrementSeconds;
  if (
    increment === undefined ||
    state.deadline === null ||
    !state.currentPlayerId
  )
    return;
  state.remainingMs ??= {};
  state.remainingMs[state.currentPlayerId] =
    Math.max(0, state.deadline - now) + (completed ? increment * 1000 : 0);
}

/** Legacy rooms without timer settings retain the original limits. */
export const turnDuration = (state: ClockState): number =>
  (state.currentPlayerId === null ? undefined : state.remainingMs?.[state.currentPlayerId]) ??
  (state.timers ? state.timers.turnSeconds * 1000 : TURN_DURATION_MS);
export const proofDuration = (state: ClockState): number =>
  state.timers ? state.timers.proofSeconds * 1000 : PROOF_DURATION_MS;

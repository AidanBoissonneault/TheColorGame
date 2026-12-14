# Game SDK

Use individual imports from this private workspace package. Source lives in
`packages/shared` and `packages/platform`. Consumers need a TypeScript-aware
bundler. Only Vue features require Vue 3.5 and the board requires Vue SFC support.

## Board and proof

```ts
import { createSquareArena, validateProofDraft } from "@byaidan/sdk/board";

const arena = createSquareArena(6);
validateProofDraft(arena, arena.pieces, { partners: [], paths: [] });
```

Use `validateProof` for a completed solution. Validation throws a
`GameError` from `@byaidan/sdk/errors` on invalid input.

## Standalone timer

```ts
import { clocks, pauseClock, turnDuration, type ClockState } from "@byaidan/sdk/timer";

const clock: ClockState = {
  timers: clocks.blitzPlus,
  currentPlayerId: "one",
  deadline: null,
};
clock.deadline = Date.now() + turnDuration(clock);
// When the player finishes, bank unused time and add the increment.
pauseClock(clock, Date.now(), true);
clock.deadline = null;
```

The caller schedules expiration and clears the deadline. Pass false to bank
time without an increment. Omit incrementSeconds for a fresh budget each turn.
Use proofDuration for the separate proof budget. In Vue, import useCountdown
from `@byaidan/sdk/timer/vue` and pass a ref containing the deadline in Unix milliseconds.

## Visuals

```vue
<script setup lang="ts">
import { createSquareArena } from "@byaidan/sdk/board";
import GameBoard from "@byaidan/sdk/visuals/GameBoard";
import "@byaidan/sdk/visuals/tokens.css";
import "@byaidan/sdk/visuals/board.css";

const arena = createSquareArena(6);
</script>

<template>
  <GameBoard :arena="arena" :pieces="arena.pieces" thumbnail />
</template>
```

The tokens stylesheet sets global defaults and expects the font at
`/fonts/endless-boss-battle.ttf`. Import palette helpers from
`@byaidan/sdk/visuals` without loading CSS. For input, enable interactive
and listen for cell or stroke events. The toolbar slot accepts game controls.

## Rooms

Use `@byaidan/sdk/client` for platform sessions and room requests,
`@byaidan/sdk/contracts` for platform types and schemas, and
`@byaidan/sdk/command-id` for request IDs. The Color Game rules live behind
`@byaidan/sdk/room` (createRoomState, applyCommand and expireTurn).
Other games can use the platform client without loading those rules.

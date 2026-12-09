# Color Link implementation plan

Status: custom arena, palette, lobby and elimination requirements recorded; remaining edge cases listed below.

## Goal and scope

Build an end-to-end multiplayer game inspired by Color Link from The Devil's Plan: Dead Again finale. Deliver a complete two-player version first, with data structures and game transitions designed for more players.

- Vue frontend with client-side rendering; no SSR requirement.
- Hono API on Cloudflare Workers.
- Dedicated Cloudflare D1 database, accessed through a `DB` binding.
- All authoritative round data stored in server-side SQLite tables in D1.
- Server-authoritative placement, proof, elimination and victory decisions.
- Shared TypeScript package for input validation and game contracts.
- Live server-to-client updates after committed game actions.
- Player-created arenas, with each player able to pitch an arena or skip.
- Arena editor uses a 32 × 32 grid. The selected editor output is the arena used for play, including its playable geometry and placed starting nodes.
- Players can place nodes using up to 26 unique, predefined colors; colors come from a shared fixed palette rather than user-supplied color values.
- Multiple devices join a server-hosted, Jackbox-style lobby using a room code or invite link.
- Basic HTML/CSS, with raised board tiles and pieces, bright arcade colors, and an EIGHTFOLD-inspired sense of depth.

This document is a plan. It does not create Cloudflare resources or implement the application.

## Rules baseline

The [episode transcript](https://transcripts.foreverdreaming.org/viewtopic.php?p=385991) describes:

- The opening turn places one piece; subsequent turns place two pieces of different colors.
- Placement turns have a three-minute deadline.
- A player may challenge the preceding mover by declaring impossibility instead of placing pieces.
- The defender has five minutes to demonstrate valid connections for all colors represented on the board, placing any missing partners for the proof.
- Each path uses at least six cells, including endpoints, and paths cannot intersect or share cells.
- Successful proof defeats the challenger; failure defeats the defender. The show's match is first to three points.

The custom format uses elimination: losing removes that player while all other players remain. Play continues until exactly one player is left, and the server declares that player the winner. In a two-player game, the first elimination therefore ends the game. The show's first-to-three scoring is not the default for this project.

Do not automatically reject a structurally valid placement because a solver determines that it makes the puzzle impossible. The challenge and player-provided proof are central to the game. The server validates submitted proof rather than needing an exhaustive puzzle solver.

## Confirmed custom rules

### Palette and editor

- Use a fixed palette of 26 colors with stable IDs and A–Z labels in the shared package.
- An arena can use up to 26 distinct colors. This is a color-type limit, not a limit of 26 cells or total pieces.
- Retain paired pieces per color from the baseline rules; count starting pieces against that color's inventory.
- Build arenas on a 32 × 32 editor grid. Persist and play the submitted geometry and starting-node layout without replacing it with a template.
- Only require basic board validation and capacity for one full opening cycle; do not demand proof that every editor-created position is solvable.

### Arena selection and order chooser

Every player submits an arena or explicitly skips. Selection runs on the server after all participants respond.

| Submissions | Arena played | Player who decides turn order |
| --- | --- | --- |
| Both players submit in a two-player game | One of the two arenas, selected uniformly at random | The other player, whose arena was not selected |
| One submits and one skips | The submitted arena | The player who skipped |
| One submits and more than one skips | The submitted arena | One of the players who skipped, selected uniformly at random |
| Everyone skips | A generated, fully playable square board with a randomly selected side length greater than 8 and at most 32 | A participant selected uniformly at random |

For the all-skip case, interpret the size range as integer side lengths 9 through 32, sampled uniformly, unless a restricted set of standard sizes is later specified. Record the generated board size and chooser in D1. Selecting a skipper selects the order chooser, not a different arena.

The selected chooser explicitly chooses who goes first/second in a two-player game. Persist the decision before accepting any placement. The general engine stores a complete seat order for multiplayer.

### Elimination and recovery

- Forfeit or the losing outcome of an impossible challenge eliminates one player.
- With multiple survivors, retain the board and all remaining players; do not restart the arena or finish the match.
- Advance to the next surviving player. That player may remove up to four nodes, consistent with the earlier allowance of four or fewer, before normal placement resumes.
- End only when one survivor remains. That survivor is the winner.

## Remaining decisions and explicit working assumptions

1. **Multiplayer selection extensions:** Define the eligible order chooser when two or more players submit and at least three players participate. Proposed extension: select an arena uniformly from submissions, then choose a non-owner uniformly. Also define whether the chooser sets the full seat order or only the opening player.
2. **Recovery details:** Confirm whether recovery precedes the next player's usual two placements, whether starting nodes can be removed, and whether removed pieces return to inventory. Proposed behavior grants recovery after every nonfinal elimination in a game that started with more than two players, including when only two survivors remain.
3. **Timers:** Use the baseline three-minute placement and five-minute proof deadlines unless changed.
4. **Exhaustion:** Define behavior when fewer than two legal inventory pieces or empty cells remain. Do not silently permit a partial turn or award an automatic win.
5. **Guest identity:** Use guest display names and server-issued reconnect sessions for the Jackbox-style flow. Account registration is outside the initial scope.
6. **Reference styling:** EIGHTFOLD was not found in the local search. Locate its source or obtain a reference before attempting a close visual match; use the described raised, bright arcade direction meanwhile.

## Jackbox-style lobby and multiple devices

- A host creates a room and sees a short, human-readable room code, invite link and connected-player list.
- Players open the Vue application on their own phones, tablets or computers and join with the room code and display name.
- Each participant gets a distinct server-issued session and seat; room codes identify rooms but do not authorize actions as another player.
- Persist room code mapping, host permissions, membership, readiness, arena submissions, selected chooser and final turn order in D1.
- Show join/leave/reconnect and readiness updates on every connected screen. The host starts once required players are present and the setup requirements are complete.
- Host controls and player identity are separate concepts. The lobby creator does not automatically decide turn order.
- Each device receives the same committed game state; controls are enabled according to that participant's role and turn.
- Allow reconnect to the existing seat using its session. A second device must not silently create a duplicate player or gain another player's permissions.
- Use responsive touch-friendly controls on player devices. A separate shared-display mode is an optional future enhancement, not required to play across devices.
- Room-code allocation must handle collisions; joining should be rate limited, and expired rooms must not remain joinable.

## Architecture

| Component | Responsibility |
| --- | --- |
| Vue + Vite + TypeScript | Lobby, arena editor, board interaction, proof drawing and results |
| Worker Static Assets | Serve the compiled Vue SPA |
| Hono Worker API | Sessions, room and arena APIs, authenticated game commands |
| One Durable Object per room | Serialize commands, coordinate turns, manage WebSocket connections and schedule deadline checks |
| D1 | Authoritative application and round records, history and recovery |
| Shared TypeScript package | Input schemas, geometry helpers, pure game rules, proof validation and protocol types |

Suggested workspace:

```text
apps/
  web/
  server/
packages/
  shared/
migrations/
PLANS/
```

Use Workers Static Assets with SPA routing. Route API and WebSocket paths to the Worker rather than allowing SPA fallback to return HTML for those requests.

The Durable Object coordinates each room; D1 remains the source of truth for game data. Durable Object memory is reconstructible. Its local storage may hold infrastructure metadata needed for alarms, but cannot be the only copy of any round record.

References:

- [Cloudflare Vue guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/vue/)
- [Durable Object WebSockets and hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- [D1 binding and transactional batches](https://developers.cloudflare.com/d1/worker-api/d1-database/)

## Database and migrations

Create a dedicated D1 database and define the application's tables through versioned SQL migrations. “New schema” is implemented as this application's database and table definitions, rather than assuming PostgreSQL-style schema namespaces.

| Tables | Purpose |
| --- | --- |
| `players`, `sessions` | Player identity and reconnect credentials; store credential hashes |
| `arenas`, `arena_versions` | Editable designs and immutable published versions |
| `arena_cells`, `arena_starting_pieces` | Editor-authored playable geometry and starting nodes using fixed palette IDs |
| `rooms`, `room_players` | Room code, host, settings, membership, seat order and readiness |
| `arena_submissions` | Each player's submitted arena version or explicit skip |
| `matches`, `rounds`, `round_players` | Selected arena snapshot, rules version, phases, deadlines, turn and elimination state |
| `round_cells`, `round_pieces` | Immutable round geometry and current placed pieces |
| `turns` | Actor, placement/removal details, timing and outcome |
| `challenges`, `proof_attempts`, `proof_paths`, `proof_path_cells` | Defender/challenger, proof edits, ordered path cells and validation outcomes |
| `round_events` | Ordered durable action history for replay and reconnects |
| `command_receipts` | Idempotency keys, payload identity and committed command results |

Store the selected arena's immutable snapshot so subsequent editor changes cannot modify an existing round. Record arena selection, eligible chooser pool, selected chooser, generated board size when applicable, and chosen order on the server. Persist these once so reconnects or retries cannot reroll the arena or order chooser.

Use foreign keys, uniqueness constraints and indexes for room membership, round revision/event sequence, command IDs, piece positions and per-color inventory. Retain eliminated players and removed-piece history.

Persist every accepted game mutation, including accepted proof edits, removals, forfeits, deadline outcomes and final results. Client-only hover, drag previews and unsubmitted drafts do not constitute accepted plays.

## Shared validation

The shared package should export serializable schemas, types and deterministic validation functions. Both frontend and backend consume the same package; the server reruns all applicable validation.

### Board submission

- Positive integer dimensions and valid playable-cell coordinates.
- No duplicate cells; every starting node belongs to a playable cell.
- Editor submissions use a 32 × 32 grid; generated all-skip boards are square with sides from 9 to 32.
- Only the 26 predefined color IDs are accepted. Reject arbitrary IDs, duplicate endpoints beyond the paired-piece limit, and out-of-map starting nodes.
- Enough empty cells and usable inventory for one opening cycle: `2 × playerCount − 1` placements.
- Inventory must also permit each two-piece turn to use different colors; raw piece count alone is insufficient.
- Bounded request sizes and explicit configurable limits for future larger boards.

These checks establish basic placement capacity, not puzzle solvability. Do not add expensive solver checks or stronger arena restrictions without a rule requirement.

### Placement

- Integer coordinates inside the board and included in its playable-cell set.
- Destination unoccupied, including by another placement in the same command.
- Correct piece count: one on the opening turn, two afterward.
- Distinct colors for a two-piece turn.
- Available piece inventory and per-color limits.

### Proof

- Every represented color has its required endpoints; missing partners are supplied as proof-only placements.
- Every path cell belongs to the playable map.
- Consecutive cells are orthogonally adjacent.
- Each path connects its matching endpoints and contains at least six cells including endpoints.
- No repeated cells, shared cells, crossings, or traversal through another color's endpoints.
- Every required color is covered; unused colors do not need new paths.

Proof-only partner placements and paths are isolated from ordinary game placements. After multiplayer challenge resolution, retain their history but restore ordinary play from the challenged position before applying any recovery rules.

### Server-only authority

Validate session, membership, active-player status, phase, current turn, expected revision and deadline. Clients never supply trusted identity, winner, elimination outcome or authoritative time.

## Command processing and live synchronization

1. Client submits a command with `commandId`, `expectedRevision`, action type and payload.
2. Hono authenticates the request and routes it to the room coordinator.
3. The coordinator explicitly serializes commands across asynchronous D1 reads and writes. Single-threaded execution alone does not prevent interleaving across awaits.
4. Load authoritative state and validate the command.
5. Commit the resulting state, event and command receipt together in a D1 transactional batch. Guard the revision and ensure a stale revision cannot leave partial writes.
6. Broadcast only the committed result, including its revision and event sequence.

Use authenticated WebSockets with the Durable Object hibernation API. Validate connection origins and room membership. HTTP commands and WebSocket commands, if both supported, must share the same command-processing path.

On reconnect, request events after the last observed sequence or retrieve an authoritative snapshot. Detect event gaps and resynchronize. Retry commands using the same ID; reject reuse of an ID with a different payload. If a commit succeeds but acknowledgement/broadcast fails, the receipt and event log allow recovery without applying the move twice.

Persist deadlines in D1. Use Durable Object alarms as wake-up mechanisms, with idempotent expiry handling and recovery/reconciliation for interrupted alarm scheduling. Every command also checks deadlines. Browser clocks display time remaining but do not decide expiry.

## Game state and multiplayer support

Proposed phases:

```text
lobby → arena_submission → arena_selection → order_choice → playing
playing → proof → elimination → recovery → playing
playing/proof → finished
```

Use a single elimination game by default. Arena selection and order choice are persisted setup phases rather than client-only UI steps.

- Represent players as ordered seats with explicit active/eliminated status.
- Store the current actor and previous mover; avoid assumptions about “the other player.”
- Freeze a round's settings, arena and participant order when it starts.
- Challenges target the previous mover and freeze ordinary placement until resolved.
- Determine victory on the server after each elimination or forfeit. Finish only if exactly one active player remains.
- Proposed multiplayer continuation advances to the next surviving seat after the challenger/current actor; confirm this order for both challenge outcomes.
- Model recovery as a separate phase with an explicit allowance of zero to four node removals. The server verifies the eligible next player and removal budget.
- Record elimination reasons and ordering for results and replay.
- A disconnect does not immediately equal a forfeit. Define reconnect grace and timeout behavior with room settings.
- Handle forfeits during proof explicitly, especially if a challenger, defender or uninvolved multiplayer participant leaves.

Ship room creation for two players first. Build and test engine transitions for three or more players without enabling an unfinished multiplayer user flow.

## Frontend and visual direction

Screens:

1. Host/create room or join using a room code/invite link, with a guest session per player device.
2. Arena library/editor on a 32 × 32 grid with the fixed 26-color palette.
3. Arena pitch-or-skip and readiness.
4. Server-selected arena, order chooser, and explicit turn-order decision.
5. Game board with piece inventory, turn status, countdown, challenge and forfeit controls.
6. Proof drawing with missing-partner placement, undo and submit.
7. Results and action replay.

Use semantic HTML and a small set of CSS variables. Concentrate styling on raised tiles, chunky pieces, distinct bright colors, clear interaction states and readable labels. Include letters or symbols so pieces are identifiable without color alone.

Use a logical cell-coordinate model independent of visual transforms. An SVG overlay can render paths while cells/pieces provide accessible interaction targets. Include touch input, keyboard focus, responsive sizing, and zoom/pan for larger boards. Support reduced motion.

## Implementation milestones

- [ ] Resolve remaining edge cases and document arena-selection and challenge examples.
- [ ] Scaffold the TypeScript workspace, Vue SPA, Hono Worker and shared package.
- [ ] Define versioned game contracts and shared board/placement/proof validation.
- [ ] Create local D1 migrations and repositories.
- [ ] Implement the deterministic server game engine and two-player transitions.
- [ ] Implement Jackbox-style room codes, host controls, guest sessions, membership, readiness and multi-device reconnects backed by D1.
- [ ] Build the 32 × 32 editor, fixed 26-color palette, immutable submissions, skip handling, server-side selection and chooser decision.
- [ ] Complete placement, forfeit, impossible challenge, proof and results flows.
- [ ] Add per-room command coordination, persisted receipts/events and WebSocket broadcasts.
- [ ] Implement reconnect synchronization, deadline alarms and restart recovery.
- [ ] Verify multiplayer elimination and recovery transitions in the engine.
- [ ] Apply the minimal arcade visual treatment and inspect desktop/mobile interactions.
- [ ] Create separate development/production D1 resources and bindings, apply migrations, generate Worker types, and deploy when requested.

## Verification and acceptance criteria

- Multiple devices can join the same room by code, retain distinct seats, pitch or skip arenas, play and observe matching server state/results.
- The editor supports the full 32 × 32 grid and exactly the allowed predefined palette; the selected editor output is preserved in the played arena.
- Arena selection and chooser eligibility match every confirmed case, including all-skip generated square boards with sides 9 through 32.
- Repeated requests and reconnects cannot reroll a committed arena, chooser or turn order.
- Off-map placements fail in the browser and are independently rejected by direct API calls.
- Opening/subsequent turn counts and distinct-color rules are enforced.
- Proof checks cover short paths, diagonal moves, overlaps, wrong endpoints and missing partners.
- Challenge success/failure and forfeits produce server-decided outcomes.
- D1 contains the full accepted round history and final state.
- A persistence failure never broadcasts an accepted move.
- Duplicate commands, simultaneous actions and stale revisions cannot apply extra moves or partial turns.
- Reconnects and coordinator restarts recover the same state and deadlines.
- Timeout handling is idempotent, including races with proof or placement submission.
- Three-player engine scenarios retain other players after an elimination, resolve both challenge outcomes, advance to the correct survivor, enforce the four-node recovery limit, and finish only when one player remains.
- An arena that cannot support the opening placement cycle is rejected with a useful validation message.
- Type checking, production build, focused engine/validation tests and Cloudflare runtime integration checks pass.

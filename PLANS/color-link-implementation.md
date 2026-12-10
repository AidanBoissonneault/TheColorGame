# The Color Game ByAidan implementation plan

Status: implemented for 2–8 players and deployed to [https://thecolorgame.byaidan.com](https://thecolorgame.byaidan.com), Worker version `df8f12aa-f44a-4a05-a3fe-b2094ffea148`. Migrations `0001_initial`, `0002_proof_geometry`, and `0003_retention_indexes` are applied to local D1 and both remote databases. All unit, Workers integration, browser, and type checks pass.

## Goal and scope

Build around a 2–8-player multiplayer game inspired by Color Link from The Devil's Plan: Dead Again finale. Make lobby setup, turn order, elimination, recovery, and results work for the full player range from the outset.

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
- Basic HTML/CSS and reusable Vue components, with a dark game menu, raised checkerboard tiles, and vibrant circular poker tokens. Use EIGHTFOLD's font and sense of depth, with no chess artwork or promotional landing-page copy.

Implementation lives in `apps/web`, `apps/server`, and `packages/shared`. See the root README for local development, tests and provisioned Cloudflare resources.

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

| Submissions                                           | Arena played                                                                                                | Player who decides turn order                                                     |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| At least two players submit                           | One submitted arena, selected uniformly at random                                                           | A non-owner selected uniformly; with exactly two submissions, the other submitter |
| One player submits and one skips in a two-player game | The submitted arena                                                                                         | The player who skipped                                                            |
| One player submits and multiple others skip           | The submitted arena                                                                                         | One skipper, selected uniformly at random                                         |
| Everyone skips                                        | A generated, fully playable square board with a randomly selected side length greater than 8 and at most 32 | A participant selected uniformly at random                                        |

For the all-skip case, interpret the size range as integer side lengths 9 through 32, sampled uniformly, unless a restricted set of standard sizes is later specified. Record the generated board size and chooser in D1. Selecting a skipper selects the order chooser, not a different arena.

The selected chooser explicitly chooses the opening player. Remaining players keep lobby seat order. Persist the decision before accepting any placement.

### Elimination and recovery

- Forfeit or the losing outcome of an impossible challenge eliminates one player.
- With multiple survivors, retain the board and all remaining players; do not restart the arena or finish the match.
- Advance to the next surviving player. That player may remove up to four nodes, consistent with the earlier allowance of four or fewer, before normal placement resumes.
- End only when one survivor remains. That survivor is the winner.

## Implemented decisions and edge policies

1. **Multiplayer selection extensions:** Select an arena uniformly from submissions, then choose a non-owner uniformly. The chooser selects the opening player; remaining seats retain lobby order. Opening-player choice was confirmed by the user; chooser eligibility for multiple submissions in larger lobbies uses the documented extension.
2. **Recovery details:** Confirmed by the user: remove zero to four nodes, including starting nodes, return pieces to inventory, then place the usual two. Recovery applies after every nonfinal elimination in a game that started with more than two players, including when only two survivors remain.
3. **Timers:** Use the baseline three-minute placement and five-minute proof deadlines unless changed.
4. **Exhaustion:** No partial turn or automatic win. The player may challenge the preceding move or forfeit; otherwise the deadline eventually eliminates them.
5. **Guest identity:** Use guest display names and server-issued reconnect sessions for the Jackbox-style flow. Account registration is outside the initial scope.
6. **Reference styling:** EIGHTFOLD is at `C:/Users/aidan/Documents/programming/selfForFun/HTML/KnightsTour`. Copy its Endless Boss Battle font and checkerboard depth treatment. Use dark neutral game chrome, with vivid OKLCH accent colors on buttons, headings and panels that vary by page refresh. Keep the fixed 26-color token and path palette identical across clients. Proof-picker chips match those colors; token and chip IDs are not visible. No purple-heavy menu, chess artwork, slogans or marketing sections. Final display name: **The Color Game ByAidan**.
7. **Setup and disconnects:** Seats survive disconnects; active-turn deadlines continue. Setup has no automatic timeout. Start a new room if setup is abandoned. Rooms expire after seven days, then the daily retention job deletes their associated game, history, and session data within 24 hours.

## Jackbox-style lobby and multiple devices

- A host creates a room and sees a short, human-readable room code, invite link and connected-player list.
- Players open the Vue application on their own phones, tablets or computers and join with the room code and display name.
- Each participant gets a distinct server-issued session and seat; room codes identify rooms but do not authorize actions as another player.
- Persist room code mapping, host permissions, membership, readiness, arena submissions, selected chooser and final turn order in D1.
- Show new participants and readiness updates on every connected screen, with local connection/reconnect status. The host starts once required players are present and the setup requirements are complete. Per-player presence and lobby kick/leave management remain future work.
- Host controls and player identity are separate concepts. The lobby creator does not automatically decide turn order.
- Each device receives the same committed game state; controls are enabled according to that participant's role and turn.
- Allow reconnect to the existing seat using its session. A second device must not silently create a duplicate player or gain another player's permissions.
- Use responsive touch-friendly controls on player devices. A separate shared-display mode is an optional future enhancement, not required to play across devices.
- Room-code allocation must handle collisions; joining should be rate limited, and expired rooms must not remain joinable.

## Architecture

| Component                   | Responsibility                                                                                  |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| Vue + Vite + TypeScript     | Lobby, arena editor, board interaction, proof drawing and results                               |
| Worker Static Assets        | Serve the compiled Vue SPA                                                                      |
| Hono Worker API             | Sessions, room and arena APIs, authenticated game commands                                      |
| One Durable Object per room | Serialize commands, coordinate turns, manage WebSocket connections and schedule deadline checks |
| D1                          | Authoritative application and round records, history and recovery                               |
| Shared TypeScript package   | Input schemas, geometry helpers, pure game rules, proof validation and protocol types           |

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

Create a dedicated D1 database and define the application's tables through versioned SQL migrations. “New schema” is implemented as this application's database and table definitions, rather than assuming PostgreSQL-style schema namespaces. Migrations `0001_initial`, `0002_proof_geometry`, and `0003_retention_indexes` are applied locally and to both remote D1 databases.

| Tables                                                                              | Purpose                                                                                                                           |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `players`, `sessions`                                                               | Player identity and reconnect credentials; store credential hashes                                                                |
| Future `arenas`, `arena_versions`                                                   | Optional reusable cross-room arena library; currently editor drafts stay on the device and immutable submissions are stored below |
| `rooms`, `room_players`                                                             | Room code, host, settings, membership, seat order and readiness                                                                   |
| `arena_submissions`                                                                 | Each player's submitted arena version or explicit skip                                                                            |
| `rounds`, `room_players`                                                            | One elimination game per room: arena snapshot, phases, deadlines, turn and player elimination state                               |
| `round_cells`, `round_pieces`                                                       | Immutable round geometry and current placed pieces                                                                                |
| `turns`                                                                             | Actor, placement/removal details, timing and outcome                                                                              |
| `challenges`, `proof_attempts`, `proof_paths`, `proof_path_cells`, `proof_partners` | Defender/challenger, proof edits, ordered path cells, temporary partners and validation outcomes                                  |
| `round_events`                                                                      | Ordered durable action history for replay and reconnects                                                                          |
| `command_receipts`                                                                  | Idempotency keys, payload identity and committed command results                                                                  |

Store the selected arena's immutable snapshot so subsequent editor changes cannot modify an existing round. Record arena selection, eligible chooser pool, selected chooser, generated board size when applicable, and chosen order on the server. Persist these once so reconnects or retries cannot reroll the arena or order chooser.

Use foreign keys, uniqueness constraints and indexes for room membership, round revision/event sequence, command IDs, piece positions and per-color inventory. Retain eliminated players and removed-piece history.

Persist every accepted game mutation, including accepted proof edits, removals, forfeits, deadline outcomes and final results. Client-only hover, drag previews and unsubmitted drafts do not constitute accepted plays.

The production Worker is named `thecolorgame` (lowercase, as required by Wrangler), and is deployed at `https://thecolorgame.byaidan.com` as version `df8f12aa-f44a-4a05-a3fe-b2094ffea148`. The default Wrangler D1 binding points at `color-vision-development`; local `wrangler dev` uses the local D1 emulator. The remote databases are `color-vision-development` and `color-vision-production`. The daily cleanup cron is `17 4 * * *` (04:17 UTC).

## Privacy and retention

- `/terms` and `/privacy` pages are implemented. The approved contact address is `aidanboissonneault@gmail.com`.
- Rooms expire seven days after creation. A daily cron runs at 04:17 UTC and deletes expired rooms plus associated live game, history, and session data; deletion therefore occurs within 24 hours after expiry, or about eight days after creation.
- Browser arena drafts remain on the device until cleared. Application cleanup does not cover Cloudflare platform logs or backups.
- Durable Object storage contains only the room UUID as metadata; D1 is authoritative for room and game records.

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

Setup commands retry revision conflicts up to eight times. Gameplay commands with a stale revision are rejected for the client to resolve; they are not automatically retried.

For LAN HTTP play on phones, command ID generation falls back to UUID generation when `crypto.randomUUID` is unavailable.

Persist deadlines in D1. Use Durable Object alarms as wake-up mechanisms, with idempotent expiry handling and recovery/reconciliation for interrupted alarm scheduling. Every command also checks deadlines. Browser clocks display time remaining but do not decide expiry.

## Game state and multiplayer support

Implemented phases:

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
- After an elimination, advance using the next surviving seat; finish only when one player remains.
- Model recovery as a separate phase with an explicit allowance of zero to four node removals. The server verifies the eligible next player and removal budget.
- Record elimination reasons and ordering for results and replay.
- A disconnect does not immediately equal a forfeit. Seats persist through disconnects and active turn deadlines continue.
- Handle forfeits during proof explicitly, especially if a challenger, defender or uninvolved multiplayer participant leaves.

The lobby supports two to eight players. Eight-player room handling passed Workers integration checks; three-device gameplay, elimination, and recovery passed Playwright coverage.

## Frontend and visual direction

Screens:

1. Host/create room or join using a room code/invite link, with a guest session per player device. Put Create and Join cards side by side on desktop and stack them on mobile.
2. Arena editor on a 32 × 32 grid with the fixed 26-color palette and local draft persistence. A reusable server-backed arena library is future work.
3. Arena pitch-or-skip and readiness.
4. Server-selected arena, order chooser, and explicit turn-order decision.
5. Game board with piece inventory, turn status, countdown, challenge and forfeit controls.
6. Proof drawing with missing-partner placement, undo and submit.
7. Results and action replay.

Use semantic HTML, shared global CSS and reusable Vue components. Prioritize a dark, stripped-back arcade game interface with raised checkerboard tiles, circular poker tokens, and vivid OKLCH accents that vary by page refresh. Keep token and path colors fixed across clients. Match proof-picker chips to the fixed color palette without visible color IDs; preserve accessible labels and machine-readable color attributes. No marketing hero, slogans, decorative eyebrows, or web-app landing-page extras. Use the EIGHTFOLD font.

Use a logical cell-coordinate model independent of visual transforms. An SVG overlay can render paths while cells/pieces provide accessible interaction targets. Include touch input, keyboard focus, responsive sizing, and zoom/pan for larger boards. Support reduced motion.

## Implementation milestones

- [x] Resolve edge cases and document arena-selection and challenge examples.
- [x] Scaffold the TypeScript workspace, Vue SPA, Hono Worker and shared package.
- [x] Define game contracts and shared board/placement/proof validation.
- [x] Create local D1 migrations and repositories.
- [x] Implement the deterministic server game engine and multiplayer transitions for 2–8 players.
- [x] Implement Jackbox-style room codes, host controls, guest sessions, membership, readiness and multi-device reconnects backed by D1.
- [x] Build the 32 × 32 editor, fixed 26-color palette, immutable submissions, skip handling, server-side selection and chooser decision.
- [x] Complete placement, forfeit, impossible challenge, proof and results flows.
- [x] Add per-room command coordination, persisted receipts/events and WebSocket broadcasts.
- [x] Implement reconnect synchronization, deadline alarms and restart recovery.
- [x] Verify eight-player room handling in Workers integration tests and elimination/recovery in a three-device browser game.
- [x] Add paginated server-backed action replay.
- [x] Apply the dark arcade/poker-token visual revision, with no visible token IDs or chess artwork.
- [x] Inspect desktop and mobile rendering. Desktop menu, 390 px mobile menu and proof views were visually checked; 320 px and 390 px viewport/touch checks passed without overflow. Checks used browser emulation, not physical phones.
- [x] Create separate development/production D1 resources and bindings, apply migrations, and generate Worker types.
- [x] Publish and verify the production Worker. Packaging can be verified with dry runs for both environments.

Use a local Git repository and commit between major milestones. Vitest covers shared rules, Vue behavior and backend helpers; Workers Vitest exercises actual D1/Durable Objects; Playwright tests the built application against a dedicated local Worker and test database.

Release verification: all 104 Vitest tests, 15 Workers integration tests, eight Playwright browser tests, and type checking passed. A public smoke test passed 1/1 without local servers; HTTP checks for the site root, `/api/health`, `/privacy`, and `/terms` returned 200, and a finished test room was verified in remote D1. The public two-device browser flow covered guest play, reconnect, challenge, and forfeit.

## Verification and acceptance criteria

- Multiple devices can join the same room by code, retain distinct seats, pitch or skip arenas, play and observe matching server state/results.
- The lobby accepts 2–8 players; eight-player room handling is covered by Workers integration tests and a three-device game is covered by Playwright.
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

# Mobile and editor QoL implementation plan

Status: completed and deployed at https://thecolorgame.byaidan.com. The verification gate below passed.

## Confirmed rules

- Concurrent work: another agent owns the user-approved change to 16 predefined token colors and pixel-shaped tokens. Preserve those edits and their associated limits/tests; this QoL work must not restore the former palette or chip styling. Keep new-board size rules independent from token-palette size.
- All **new** arenas are at most 16 × 16. The editor submits playable squares only and has no starting-piece picker. Keep existing 32 × 32 games and replays readable and playable through completion; never truncate or rewrite their stored snapshots. New all-skip boards also use sizes no larger than 16.
- Arena holes may create disconnected components. Each four-neighbor component must independently contain a simple path of at least six cells and enough playable cells for the complete opening cycle (`2 × active players − 1`). Validate each component separately.
- Shape editing is one continuous add/remove stroke. Pointer-down on a playable square chooses erase for that stroke; pointer-down on an empty square chooses add. A cell is applied at most once per stroke, so retracing cannot toggle it back. There is no add/erase mode toggle.
- Drag a palette piece only during gameplay placement or proof partner placement. Dropping places one piece once; dragging over multiple cells must not paint pieces.
- When a new proof path crosses an existing path, delete that entire older path and keep the new path going. A path cannot pass through another color's endpoint.
- A player can forfeit in every nonterminal room phase. In the lobby this is withdrawal: do not award a winner, reassign the host, and keep the room open for replacement joins. After start, forfeit eliminates the player; a single remaining player wins. A selected arena never rerolls because its owner or chooser forfeited. Terminal results are immutable.
- Active editor and game views fit a single mobile viewport. Legal pages remain normally scrollable.

## Implementation sequence

### 1. Shared arena rules and legacy compatibility

- Separate validation for new submissions from validation/parsing of stored arena snapshots. Enforce the 16 × 16 cap and zero starting pieces only on new submissions and generated arenas; retain 32 × 32 compatibility for existing room state, events, history, and replay.
- Make the editor default 16 × 16 and remove presets above 16. Generate new all-skip boards within the existing supported lower bound and a 16 maximum.
- Compute four-neighbor connected components in shared validation. For every component, check a simple six-cell path and opening-cycle cell capacity; keep whole-arena duplicate/off-map checks. Give useful component-specific validation errors.
- Add shared tests for new/legacy bounds, empty starting-piece submissions, multiple components, path capacity, and 2–8-player opening-cycle limits.

### 2. Pointer gesture foundation and shape editor

- Extend `GameBoard` with an accessible pointer gesture surface while retaining keyboard/click cell activation. Use pointer capture, pointer-up/cancel cleanup, and a `ResizeObserver`-updated board rectangle. Convert `clientX/clientY` to logical cells from the current rectangle and dimensions; interpolate coalesced/missed movement so fast drags do not skip cells. Stop at the board edge; proof paths stop at holes, while shape strokes may add or remove any cell inside the editor grid.
- Keep logical arena coordinates independent of CSS sizing. Lock the operation chosen at pointer-down for the whole stroke, deduplicate visited cells, and expose one-step undo for the most recent stroke. Release capture and clear gesture state on pointer cancel, component unmount, and board resize.
- Make the editor shape-only: remove color selection and piece/erase tools; submit `pieces: []`. Use paint-drag add/remove behavior above. Existing persisted game submissions remain untouched.
- Cover pointer painting/removal, retracing, holes, undo, pointer cancellation, resize, and keyboard cell editing with component/composable tests.

### 3. Gameplay placement, proof drawing, and recovery input

- Add a reusable drag/drop gesture for palette pieces in placement and proof-partner mode. Show a preview; commit one piece on a valid drop; keep palette-select-then-tap as an accessible alternative. A stroke never places multiple pieces.
- Convert proof drawing to continuous hold/drag on the board. Start from either endpoint of the selected color; follow orthogonal playable cells only. Retracing the immediately previous segment backtracks the path tail; revisiting another cell is rejected. Starting a fresh stroke at an endpoint replaces that color's prior draft path.
- On crossing another color's existing path, remove the whole older path and continue the active path. Block crossing another color's endpoint. Keep incomplete paths editable; validate the full proof with the existing shared validator before submit. Pointer cancellation rolls back the in-progress gesture, while pointer-up keeps the partial path.
- Keep recovery removal as a deliberate selection/commit action; it must not inherit drag-to-place behavior.
- Test mouse and touch gestures, endpoint start/restart, backtracking, crossing deletion with continuation, endpoint blocking, invalid holes, cancel, one-piece drop, and server-side proof validation.

### 4. Universal forfeit and deterministic phase transitions

- Add an always-available forfeit/withdraw action in lobby, arena submission, order choice, playing, proof, and recovery. Require an explicit confirmation. Hide it after elimination/finish.
- Route the action through the shared engine and the existing serialized RoomDO command path. In the lobby, withdraw without declaring a winner; reassign host to the lowest-seat active player, and make the first replacement join host if nobody remains. Keep replacements possible before start.
- After start, eliminate the actor and transition atomically. Preserve an already-selected arena. If the chooser forfeits, select a replacement from the still-eligible active players without rerolling that arena. During proof, a challenger/defender forfeit resolves that contest by elimination; an uninvolved player's forfeit leaves the proof and deadline intact unless it creates the last survivor. Preserve an unaffected current turn and deadline when an off-turn player forfeits. Finish and clear transient challenge/proof state when exactly one player remains.
- Persist state, event, and command receipt in the existing D1 transaction/batch before broadcast. Reject retries/replays that would change a finished result.
- Add engine and Workers integration cases for lobby host departure/empty lobby/replacement, every started setup phase, chooser and arena-owner departure, active/current and off-turn forfeits, both proof participants and a spectator, 2/3/8 players, last-survivor result, duplicate command, and atomic event/receipt behavior.

### 5. Single-viewport mobile editor and game layout

- On active editor/game views, use `100dvh` with safe-area insets and internal layout regions; prevent document scrolling while preserving legal-page scrolling. Across mobile room phases, replace the top site header with bottom room/connection controls. Keep turn/status at the top-left; put player-list access, forfeit, and phase actions in the compact bottom controls.
- Size the board to the smaller of available width and height using `ResizeObserver`; show all 16 × 16 cells, including valid separated regions, without zoom controls or board scrolling. Keep existing 32 × 32 rounds/replays visible via the same fit calculation, even when their cells must be smaller.
- Put the token picker behind an overlay toggle on mobile. Implement dialog semantics, Escape and outside-tap dismissal, focus entry/restore, and body scroll lock. Keep primary controls at least 44 px; board cells may be smaller when required to fit 16 × 16.
- Disable raised hover transforms on coarse pointers while preserving desktop hover. Keep the dark arcade/neon OKLCH accents that vary per refresh, the current fixed token palette and appearance maintained by the token agent, and the Endless Boss Battle/Eightfold font treatment.
- Add browser layout checks at 320 × 568 and 390 × 844, portrait and landscape, plus desktop. Assert no page scroll on active views, full-board visibility, usable dock/overlay controls, coarse-pointer stability, and legacy 32 × 32 rendering.

### 6. End-to-end verification and release gate

- Add Playwright coverage using real mouse and touch pointer sequences (CDP touch input, not tap-only emulation) for uninterrupted drags, missed/coalesced movement, holes, path crossings, cancel/unmount, drop placement, and shape strokes.
- Verify two- and three-device browser flows, eight-player room/lifecycle behavior in Workers integration tests, and an eight-player mobile roster. Include lobby withdrawal/replacement, setup forfeits, gameplay/proof forfeits, and immutable final results. Restore a legacy 32 × 32 active room and replay as compatibility cases.
- Run the shared/component suite, Workers/D1 integration suite, Playwright suite, typecheck, and production build. Inspect phone-sized editor, placement, proof, and recovery screens. Do not deploy until these gates pass and the resulting changes are reviewed.

## Likely code areas

- Shared contracts and rules: `packages/shared/src/constants.ts`, `schemas.ts`, `validation/arena.ts`, `geometry.ts`, `engine/setup.ts`, `engine/play.ts`, `engine/elimination.ts`, `engine/commands.ts`.
- Board/input/UI: `apps/web/src/components/board/GameBoard.vue`, `apps/web/src/composables/useArenaEditor.ts`, `useProof.ts`, `usePlacement.ts`, `apps/web/src/views/ArenaView.vue`, `GameView.vue`, `apps/web/src/components/game/*`, `apps/web/src/styles/board.css`, `global.css`.
- Persistence and command behavior: `apps/server/src/coordinator/room-object.ts`, relevant shared/Workers tests, and `tests/e2e/*`. Prefer no schema migration unless implementation shows that persisted state cannot be safely versioned/read compatibly.

## Commit-sized milestones

1. `feat(shared): cap new arenas and validate disconnected components`
2. `feat(board): add captured pointer strokes and shape-only editor`
3. `feat(game): support drag placement and continuous proof paths`
4. `feat(game): allow deterministic forfeits across room phases`
5. `feat(mobile): fit editor and game into one viewport`
6. `test(e2e): cover pointer gestures, phone layouts, and legacy boards`

Each milestone gets its focused test gate before the next begins; keep the production deployment for the final reviewed release only.

## Progress

- Plan committed in `04d490d`; concurrent token-work boundary recorded in `f047baf`.
- Shared submission validation and room-wide forfeit lifecycle committed in `5ae61ae`. Shared tests: 70 passed. Workers/D1 integration tests: 19 passed.
- Frontend gestures and single-viewport mobile controls committed in `1214cb8`, preserving the concurrent 16-color/pixel-token changes. Type checking, 130 Vitest tests, and 19 Workers/D1 integration tests pass.
- Browser regression coverage and landscape proof-control fix committed in `41713f3`. All 17 Playwright tests pass, including full-board/no-scroll/touch-target checks in editor, placement, proof, and recovery at 320 × 568, 390 × 844, and 844 × 390. Landscape proof controls use a horizontal arrangement so the board retains usable height.
- Published production version `4c17a0e1-6c49-4da0-b9fc-0dc62c6386ca`. Public two-device gameplay, reconnect, challenge, and forfeit smoke test passed. Home, health, privacy, and terms returned HTTP 200. Public smoke coverage also identified a test-only arena-selection timing race; its chooser lookup now waits for the server's order-choice phase.
- No D1 migration was needed. Concurrent token changes were preserved. Physical-device testing remains outside the browser-emulation verification performed here.

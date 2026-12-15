# Games ByAidan

This monorepo serves a shared game directory, account system and room API at `games.byaidan.com`. Play **The Color Game** at `/color`. **The Hidden Stock Game** is coming soon. Enter a three-letter code at `/` or open `/r/ABC` to find the right game. Local play is available in The Color Game.

See [Adding a game and migrating accounts](PLANS/games-platform.md) for the adapter contract, rollout and rollback.

## The Color Game

A multiplayer-first Color Link game for 2–8 players, built with a Vue SPA, a Hono API on Cloudflare Workers, D1 persistence, and a Durable Object per room for ordered commands and WebSocket updates. The interface uses a stripped-back dark arcade style. Vivid OKLCH accent colors on buttons and headings vary by page refresh; the game palette stays identical across clients. Additional token pairs display matching IDs. Create, Join, and Watch share one tabbed menu, with rules beside it on desktop and below on phones. Boards use light and gray tiles, outlined pieces, and an optional isometric view with solid piece depth. Surfaces use flat colors and raised edges without gradients or separator borders.

## Run locally

Requires Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open `http://localhost:5173`. The API runs on port 8787. The development command applies migrations to the **local** D1 emulator first. Local development does not write to either remote database.

To play on multiple devices, open `http://<this-computer's-LAN-IP>:5173` on devices on the same network. Create a room, share its three-letter code or invite link, and join from the other devices. Each device has its own guest session. Refreshing restores the same seat; separate browser profiles can simulate separate devices.

The host can start arena submission with at least two players; ready checks are optional. Each player submits an arena or skips. The server selects the arena and order chooser. The chooser picks the first player; remaining players retain lobby seat order.

Choose **Watch room** on a shared screen or TV to follow a room without taking a player seat. Viewers can join a full or running room and see setup, turn order, live placement drafts, proof drawing, and results. Viewer sessions are read-only at the API and WebSocket layers. Use Fullscreen for a room display; Leave screen returns to the menu without forfeiting a player.

## Optional accounts

Apply migrations through 0007 before starting the platform. Local Wrangler reads the ignored file `.dev.vars`. Configure the same bindings separately for each Worker environment. Store secrets with Wrangler secrets, never in version control.

- Set `BETTER_AUTH_URL` to the public origin (locally `http://localhost:5173`) and `BETTER_AUTH_SECRET` to a stable, randomly generated secret of at least 32 bytes. Better Auth uses the default session cookie and D1 session table. Game seat tokens are independent.
- Set `RESEND_API_KEY` and `EMAIL_FROM` with a verified sender for email verification and password reset.
- Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Register the origin plus `/api/auth/callback/google` for local testing. Production retains the registered callback on the original domain.

Missing provider pairs disable that method. Guest play works without credentials. On first verified sign-in, players choose a nickname and a unique username. Terms acceptance is recorded with their profile.

## The Color Game rules

- Two to eight players; eight-player room handling is covered by Workers integration tests, and three-device gameplay is covered by browser tests.
- Shape-only arena editor up to 64 by 64, within the range set by the host in the lobby. Drag from an existing square to erase, or an empty square to add; undo restores the last stroke. New arenas start without tokens.
- Disconnected regions are allowed when each independently supports a six-cell path and a complete opening cycle for the active players.
- Board-sized token inventory, with two tokens per pair and up to 2,048 pairs.
- Opening turn places one token; later turns place two of different colors.
- Placement turns have a three-minute limit and proofs have a five-minute limit. Recovery and its following placement share the turn deadline; running out of time eliminates the active player.
- Declare impossible on your turn to challenge the preceding mover. The defender must prove all represented colors within the proof time limit.
- Proof may temporarily place missing partners. Every path uses at least six cells including endpoints, moves orthogonally, and shares no cells with another path.
- Proof-picker chips use the same fixed colors as their matching tokens and paths, without visible color IDs.
- A valid proof eliminates the challenger. Defender forfeiture or proof timeout eliminates the defender. Invalid proof submissions are rejected and can be repaired before the deadline.
- Every nonfinal elimination in a game that started with more than two players gives the next player an optional zero-to-four-token removal action. Starting tokens can be removed, and removed colors return to inventory.
- One remaining player wins. The same board remains in play after eliminations.
- Structural placement validation does not solve the puzzle or prevent an impossible position from being played.
- Players can withdraw from the lobby or forfeit during any active setup/game phase. Lobby hosts are replaced automatically; a selected arena is preserved when its owner leaves.
- Draw proof paths with a continuous mouse or touch drag. Crossing another path removes that entire path; other colors' endpoints remain blocked. Tokens support drag-and-drop and select-then-tap placement.
- Mobile editor/game screens show the full board without zoom, with the current player, timer, token picker, options, and forfeit at the top, and a checkmark confirmation button at the bottom. Existing larger stored boards remain readable and playable.

With two submitted arenas, select one at random and let the other player choose order. With one arena and any number of skips, choose an order chooser from the skippers. If everyone skips, generate a square board with a uniformly random side length from 9 through 16 and select a random chooser. For multiple submissions in a larger lobby, select an arena randomly and select a chooser from players other than its owner.

When no two-token placement is available, the player can still challenge a preceding move or forfeit; there is no automatic win for filling the board. Disconnects preserve seats and do not stop the server deadline. Setup has no automatic timeout; an abandoned setup can be replaced with a new room.

## Code organization

```text
packages/platform/src/  Shared contracts, game catalogue, room client and session storage
apps/main-menu/src/
  platform/       Game directory and board preview
apps/the-color-game/src/    Color screens, solo play, proofs and room engine
apps/the-memory-holdem-game/src/    Lobby, practice, poker rules and table
packages/ui/src/    Shared navigation, profiles, tokens, presence and styles
apps/server/src/
  games/          Rules registry and Color Game projections
  routes/         Hono HTTP endpoints
  coordinator/    Room Durable Object, serialized commands, broadcasts and alarms
  repositories/   D1 state, projections, events, authentication and replay queries
  lib/            Request validation, cryptography and error responses
packages/sdk/       Public imports and usage examples in packages/sdk/README.md
packages/shared/src/
  board/            Arena geometry, placement and validators
  timer/            Clock presets, budgets and optional Vue countdown
  visuals/          Palette, board component, input helpers and styles
migrations/       Versioned SQLite schema migrations
tests/workers/    Integration tests in the actual Workers runtime
tests/e2e/        Playwright tests against the built SPA and local Worker
PLANS/            Architecture, implementation progress and decisions
```

Input schemas and validation are shared by browser and server. The server checks identity, turn, revision and deadline independently. Every accepted mutation commits its snapshot, relational projections, event and idempotency receipt in one D1 batch before broadcasting. Reconnects load a current snapshot; results offer paginated history replay.

Editor drafts persist on the device per room/player. Submitted arenas and their selected round geometry persist in D1. A reusable cross-room arena library is outside the implemented first version.

Setup actions use bounded conflict retries, up to eight attempts. Gameplay commands with a stale revision return an error for the client to resolve; they are not replayed automatically.

For LAN HTTP play on phones, command ID generation falls back to UUID generation when the browser lacks `crypto.randomUUID`.

## Terms, privacy, and retention

The app provides `/terms` and `/privacy` pages. Contact: [aidanboissonneault@gmail.com](mailto:aidanboissonneault@gmail.com).

Rooms expire after 20 minutes without player activity, reduced to 10 minutes once the first game starts, including rematches. Joins, accepted commands and player input count. Passive viewing, automatic deadlines and reconnects do not. A daily cleanup runs at 04:17 UTC and deletes expired rooms with their associated live game, history, and session data. Since cleanup runs once per day, deletion happens within 24 hours after expiry. Browser arena drafts remain on the device until cleared. This application cleanup does not cover Cloudflare platform logs or backups. Durable Objects store the room UUID as metadata; D1 holds the authoritative room and game records.

## Tests and checks

Install Chromium once:

```sh
npx playwright install chromium
```

```sh
npm test                 # Shared engine, validation, Vue components/composables, API helpers
npm run test:workers     # Real local D1, Durable Objects, alarms, receipts, replay and restart recovery
npm run test:e2e         # Multi-device browser gameplay, editor, proof, replay and elimination/recovery
npm run typecheck       # Vue, server, shared package and test/tool TypeScript
npm run build
npm run accounts:rehearse # Synthetic account transfer and rollback
npm run check           # All of the above
```

Playwright builds the SPA and starts a local Worker on `http://localhost:8788`, with its own D1 storage in `.wrangler/e2e`. It does not use the development server or remote D1. Traces, screenshots and reports are ignored by Git. The editor/game screenshot is written into the test's output directory for visual inspection.

PostCSS nesting is configured in `postcss.config.js`. Global styles and small reusable Vue components keep repeated CSS and markup limited.

## Cloudflare resources

Development uses the games-development database, with a local emulator for Wrangler dev. Production keeps the existing `thecolorgame` Worker, its Durable Objects and `color-vision-production` database. The Worker serves `games.byaidan.com` and redirects the original game domain. See [production routing](PLANS/games-platform.md#production-routing) for OAuth and rollback details.

To validate packaging without deploying:

```sh
npm run deploy:check
npm run deploy:check:production
```

Regenerate binding/runtime types after configuration changes:

```sh
npm run types
```

## Font licensing

Endless Boss Battle by NAL is licensed separately from the project code.
The bundled font identifies [CC BY-SA 3.0](apps/main-menu/public/fonts/CC-BY-SA-3.0.txt)
in its metadata. See the [font credits](apps/main-menu/public/fonts/endless-boss-battle-LICENSE.txt).

[Chequered Ink's DaFont listing](https://www.dafont.com/endless-boss-battle.font)
specifies different terms. Confirm which license accompanied the original
download before redistributing the font or using it commercially.

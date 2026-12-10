# The Color Game ByAidan

A multiplayer-first Color Link game for 2–8 players, built with a Vue SPA, a Hono API on Cloudflare Workers, D1 persistence, and a Durable Object per room for ordered commands and WebSocket updates. The interface uses a stripped-back dark arcade style. Vivid OKLCH accent colors on buttons, headings, and panels vary by page refresh; the fixed 26-color game palette stays identical across clients. Tokens and proof-picker chips show matching colors without visible IDs. Create and Join cards sit side by side on desktop and stack on mobile, with Rules below them.

## Run locally

Requires Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open `http://localhost:5173`. The API runs on port 8787. The development command applies migrations to the **local** D1 emulator first. Local development does not write to either remote database.

To play on multiple devices, open `http://<this-computer's-LAN-IP>:5173` on devices on the same network. Create a room, share its six-character code or invite link, and join from the other devices. Each device has its own guest session. Refreshing restores the same seat; separate browser profiles can simulate separate devices.

Everyone marks ready, then the host starts arena submission. Each player submits an arena or skips. The server selects the arena and order chooser. The chooser picks the first player; remaining players retain lobby seat order.

## Rules implemented

- Two to eight players; eight-player room handling is covered by Workers integration tests, and three-device gameplay is covered by browser tests.
- Arena editor up to 32 × 32 with small-board presets, holes, and starting tokens.
- Fixed 26-color palette, with two tokens per color including arena starting tokens.
- Opening turn places one token; later turns place two of different colors.
- Three minutes per placement turn; recovery and its following placement share this deadline.
- Declare impossible on your turn to challenge the preceding mover. The defender gets five minutes to prove all represented colors.
- Proof may temporarily place missing partners. Every path uses at least six cells including endpoints, moves orthogonally, and shares no cells with another path.
- Proof-picker chips use the same fixed colors as their matching tokens and paths, without visible color IDs.
- A valid proof eliminates the challenger. Defender forfeiture or proof timeout eliminates the defender. Invalid proof submissions are rejected and can be repaired before the deadline.
- Every nonfinal elimination in a game that started with more than two players gives the next player an optional zero-to-four-token removal action. Starting tokens can be removed, and removed colors return to inventory.
- One remaining player wins. The same board remains in play after eliminations.
- Structural placement validation does not solve the puzzle or prevent an impossible position from being played.

With two submitted arenas, select one at random and let the other player choose order. With one arena and any number of skips, choose an order chooser from the skippers. If everyone skips, generate a square board with a uniformly random side length from 9 through 32 and select a random chooser. For multiple submissions in a larger lobby, select an arena randomly and select a chooser from players other than its owner.

When no two-token placement is available, the player can still challenge a preceding move or forfeit; there is no automatic win for filling the board. Disconnects preserve seats and do not stop the server deadline. Setup has no automatic timeout; an abandoned setup can be replaced with a new room.

## Code organization

```text
apps/web/src/
  components/     Reusable board, poker tokens/palette, panels, game controls and replay
  composables/    Arena editing, placement, proof, room and countdown state
  services/       API, reconnecting WebSockets and device session persistence
  views/          Thin screens selected by room phase
  styles/         Shared dark game styles, checkerboard and font tokens
apps/server/src/
  routes/         Hono HTTP endpoints
  coordinator/    Room Durable Object, serialized commands, broadcasts and alarms
  repositories/   D1 state, projections, events, authentication and replay queries
  lib/            Request validation, cryptography and error responses
packages/shared/
  src/engine/     Pure game transitions split by responsibility
  src/validation/ Board, placement and proof validators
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

Rooms expire seven days after creation. A daily cleanup runs at 04:17 UTC and deletes expired rooms with their associated live game, history, and session data. Since cleanup runs once per day, deletion happens within 24 hours after expiry, or about eight days after room creation. Browser arena drafts remain on the device until cleared. This application cleanup does not cover Cloudflare platform logs or backups. Durable Objects store the room UUID as metadata; D1 holds the authoritative room and game records.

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
npm run check           # All of the above
```

Playwright builds the SPA and starts a local Worker on `http://localhost:8788`, with its own D1 storage in `.wrangler/e2e`. It does not use the development server or remote D1. Traces, screenshots and reports are ignored by Git. The editor/game screenshot is written into the test's output directory for visual inspection.

Release verification passed: 104 Vitest tests, 15 Workers integration tests, eight Playwright browser tests, and type checking. Desktop menu, 390 px mobile menu and proof views were visually inspected; viewport and touch checks at 320 px and 390 px showed no overflow. Browser emulation covered two-device guest gameplay, reconnect, challenge and forfeit; this does not claim testing on physical phones.

PostCSS nesting is configured in `postcss.config.js`. Global styles and small reusable Vue components keep repeated CSS and markup limited.

## Cloudflare resources

Migrations `0001_initial`, `0002_proof_geometry`, and `0003_retention_indexes` are applied to the local D1 emulator and both remote databases:

| Target | D1 database | Worker / route / status |
| --- | --- | --- |
| Development | `color-vision-development` | Default `wrangler.jsonc` bindings; local `wrangler dev` uses an emulator |
| Production | `color-vision-production` | Worker `thecolorgame`, deployed at [https://thecolorgame.byaidan.com](https://thecolorgame.byaidan.com); version `df8f12aa-f44a-4a05-a3fe-b2094ffea148` |

Production deployment and custom domain are verified. The Worker uses the required lowercase name `thecolorgame`. A public smoke test passed 1/1 without local servers; the site root, `/api/health`, `/privacy`, and `/terms` returned HTTP 200, and a finished test room was verified in remote D1. The scheduled cleanup runs at 04:17 UTC (`17 4 * * *`).

To validate packaging without deploying:

```sh
npm run deploy:check
npm run deploy:check:production
```

Regenerate binding/runtime types after configuration changes:

```sh
npm run types
```

For a production release, apply any future migrations to `color-vision-production` with `npx wrangler d1 migrations apply color-vision-production --remote --env production`, then deploy with `npx wrangler deploy --env production`. Production and development D1 databases are separate. The default development binding points to `color-vision-development`, but local `wrangler dev` uses its local emulator.

The font is copied from the local EIGHTFOLD reference at `C:/Users/aidan/Documents/programming/selfForFun/HTML/KnightsTour/assets/Endless Boss Battle.ttf`. No chess artwork is used.

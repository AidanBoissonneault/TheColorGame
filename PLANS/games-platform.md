# Games ByAidan platform

The monorepo builds one Vue site and one Cloudflare Worker for games.byaidan.com. The directory, games, account endpoints, room API and WebSockets share an origin. This keeps account cookies on the hub host and avoids cross-origin requests. Only trusted first-party games belong here because scripts share browser storage.

| Path | Purpose |
| --- | --- |
| `/` | Game directory, account menu and code lookup |
| `/color` | The Color Game, including Local play |
| `/r/ABC` and `/?room=ABC` | Resolve a current invite and prefill the game's join screen |
| `/api/v1/games/{game}/rooms` | Create, join, watch, load, command, ticket, WebSocket and history operations |
| `/api/rooms` | Color-only compatibility route |
| `/api/profile` and `/api/auth/*` | Shared profiles and Better Auth |

## Add a game

1. Add a stable lowercase slug, title, description and seat count to `games` in [contracts.ts](../packages/platform/src/contracts.ts). Define your state extending BaseRoom and an action schema. Keep separate rules in a workspace package for larger games. The Color Game engine remains in `packages/shared`.
2. Use [color.ts](../apps/server/src/games/color.ts) as a server example. Register the adapter in [registry.ts](../apps/server/src/games/registry.ts). Set the snapshot's gameId to the slug and preserve it through every transition. Only historical Color Game snapshots may omit it. Start with revision zero, return a new state with one revision increment per accepted action, and validate phase, turn and action constraints server-side. The coordinator increments the revision for joins.
3. Supply project and replayAction for player and spectator views. The audience is a seat ID or null for a spectator. The Color Game uses public state. Keep secrets out of public events and preview frames. Optional hooks handle joins, deadline expiry, transient previews, relational projections and event records. The coordinator owns session checks, serial execution, receipt deduplication, D1 batches, alarms and sockets. If adding relational tables, include their cleanup in retention tests.
4. Register the screen in [main.ts](../apps/web/src/main.ts) and give its entry in [Hub.vue](../apps/web/src/platform/Hub.vue) a tile illustration. Reuse ByAidan.vue, AccountMenu.vue and AmbientBackground.vue. Follow [useRoom.ts](../apps/web/src/composables/useRoom.ts) for guest entry, restoring a seat and closing sockets.

```ts
import { roomClient, roomStorage } from "@byaidan/platform/client";
import type { RoomState, GameAction } from "@color-link/shared";

const api = roomClient<RoomState, GameAction>("color");
const storage = roomStorage("color");
const result = await api.createRoom("Ada");
const seat = { code: result.room.code, playerId: result.playerId, token: result.token };
storage.storeSession(seat);
const disconnect = api.connectRoom(seat, renderRoom, showConnection);
```

5. Test a complete game, spectators, reconnect, duplicate commands, mismatched tokens and cross-game access. See [Worker tests](../tests/workers/platform.test.ts) and [browser tests](../tests/e2e/platform.spec.ts). Run `npm run check` and `npm run deploy:check:production`.

Rooms share a unique code namespace and an IP-based lobby limit. The server derives signed-in names and account IDs from the session, and links seats privately through players.user_id. Guests still use independent room credentials. Signing out leaves room access on that browser until the seat is cleared or expires. Server-side membership checks apply even with a valid account. A stored rules version mismatch rejects the room. Drain existing rooms before an incompatible version change or add a version dispatcher first.

## Migration rehearsal

Run `npm run accounts:rehearse` with Node 24. It creates two in-memory SQLite databases using the actual migrations. It checks live-room refusal, profile and password preservation, Google provider IDs, case-insensitive username uniqueness, rollback and exclusion of old sessions and OAuth tokens.

For a trusted, offline SQLite snapshot of the old database with migrations through 0006, run the following outside normal development. A D1 SQL dump must first be restored to a SQLite file. Use a private directory outside the repository with restricted access. Both files contain sensitive data, including password hashes.

```sh
node scripts/account-transfer.mjs /private/source.sqlite /private/accounts.private.sql
```

The script reads the source without modifying it and creates a new SQL file. It refuses an existing output file. Import only into an empty platform database after migrations 0001 through 0007. Never log SQL or commit exports. Reconcile the printed counts with user, account and profiles totals, run PRAGMA foreign_key_check and compare IDs, provider links and verified flags. If an import fails, start again from an empty migrated destination. Existing terms versions remain intact. Review acceptance requirements for existing accounts before launch.

## Owner-run production cutover

- Provision a separate games-production D1, set its database_id in wrangler.jsonc, apply migrations and verify the new Worker bindings. Set BETTER_AUTH_SECRET, RESEND_API_KEY, EMAIL_FROM, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the new Worker. Register `https://games.byaidan.com/api/auth/callback/google` on the Google OAuth client. Keep the original callback during the rollback window. The development callback is `http://localhost:5173/api/auth/callback/google`.
- Back up and verify restore of the old D1. Stop new legacy rooms, let existing rooms finish with an announced cutoff, then confirm no active rooms remain. Keep old codes reserved through their expiry. Show an explicit update message to stale clients.
- Freeze old account writes including callbacks, copy the final account data through a protected migration process and reconcile it before opening writes. Keep secrets and exports out of Git and logs. Test the new host with controlled accounts.
- Release the hub and the game together. Redirect the legacy homepage to /color on the hub and forward only validated three-letter room codes to /r/{code}. Old sessions, verification links and password resets do not transfer. Require a fresh sign-in. Monitor sign-in failures, join errors, socket reconnects, command latency and cleanup. Keep the legacy database read-only through the agreed recovery window.
- Before new writes, rollback by restoring old routing and reopening the legacy service. After new writes, keep the platform authoritative, roll back to a compatible client or fix forward. Returning to the old database requires a write freeze and tested reconciliation of all new account changes. Drain new rooms before any reverse switch.
- Retire old callbacks, secrets, schedules, bindings and retained copies only after verification. The owner handles merging into main and production deployment.

# UI/UX sweep

Requested scope: styling and interaction polish, preserving game rules except optional readiness for host start.

- [x] Share placement drafts immediately, including undo and reset, without committing moves.
- [x] Share proof partners and paths while drawing; retain submitted proof for opponents and the final board.
- [x] Use one create/join menu with tabs; retain the same frame in the lobby.
- [x] Put rules beside the menu on desktop and underneath on phones.
- [x] Show room codes as six individually colored animated slot reels.
- [x] Allow the host to start with at least two active players regardless of readiness.
- [x] Use stark white/black board cells (updated color direction) and remove outer board/play-area borders.
- [x] Keep matching raised token artwork on desktop and phones.
- [x] Crop play boards to active-cell bounds while preserving logical coordinates and editor access to unused cells.
- [x] Remove arena naming from the editor and gameplay header.
- [x] Add a saved overhead/corner-view setting with raised paths and solid extruded, outlined pieces and correct rotated pointer input.
- [x] Move phone player/turn-order, available-token picker, tools, timer, and forfeit into the top bar.
- [x] Reduce phone gameplay dock to a checkmark confirmation button; hide unavailable token choices.
- [x] Add screen transitions, slot reels, token tray movement, bouncing node placement, and falling removal animations.
- [x] Use a consistent dark gray app background and honor reduced motion.
- [x] Additional polish: preserve name across menu tabs, auto-select an available token, restore live previews after observer reconnect, and close phone tool menus after actions.
- [x] Remove gradients and UI separator/panel borders; use flat surfaces and hard raised edges.
- [x] Add a read-only "Watch room" mode with a shared display for lobby, setup, live drafts, proofs, turn order, and results; viewers never take player seats and cannot submit commands.
- [x] Complete final type, unit, Worker, build, browser, and visual validation.

Validation covers desktop, 320×568 and 390×844 phones, 844×390 landscape, full 16×16 boards, cropped offset arenas, corner-view drag/drop and proof drawing, live draft reset, reconnect, and submitted-proof visibility.

Final validation: `npm run check` passed: type checking, 131 unit tests, 21 Workers integration tests, production build, and all 20 Playwright tests. Visually inspected the desktop menu, phone controls, black/white isometric board with extruded pieces, and large shared viewer display. Viewer tests include full/running rooms, permission denial, reconnect, live drafts, live proof, and submitted results.

Viewer mode adds `migrations/0004_viewer_sessions.sql`. Local development and browser tests apply migrations through their existing startup commands; apply this migration to the target D1 database before releasing the new server.

Production release: migration `0004_viewer_sessions.sql` applied to `color-vision-production`; Worker `thecolorgame` deployed at https://thecolorgame.byaidan.com with version `051db629-a328-41f1-841a-b4853351c481`. Public multiplayer and shared-viewer smoke tests passed 2/2. Site root, health, privacy, and terms endpoints returned HTTP 200.

import { test, expect } from '@playwright/test';
import { createSquareArena } from '@color-link/shared';
import { command, devices, session, setupArena, snapshot, start } from './helpers';

test('two separate devices play live, reconnect, challenge and forfeit', async ({ browser }) => {
  const { host, guest, close } = await devices(browser, true);
  try {
    await start(host, guest);
    await host.getByTestId('skip-arena').click();
    await guest.getByTestId('skip-arena').click();
    const hostSession = await session(host);
    const selected = await snapshot(host);
    const chooser = selected.chooserId === hostSession.playerId ? host : guest;
    await chooser.getByTestId(`choose-first-${hostSession.playerId}`).click();
    await expect(host.getByTestId('commit-turn')).toBeVisible();
    await host.getByTestId('color-A').click();
    await host.getByTestId('board-cell-0-0').click();
    await host.getByTestId('commit-turn').click();
    await expect(guest.getByTestId('board-cell-0-0').locator('[data-color="A"]')).toBeVisible();
    await expect(guest.getByTestId('commit-turn')).toBeVisible();
    await guest.getByTestId('color-B').click();
    await guest.getByTestId('board-cell-1-0').click();
    await expect(guest.getByTestId('commit-turn')).toBeDisabled();
    await guest.getByTestId('color-C').click();
    await guest.getByTestId('board-cell-2-0').click();
    await guest.getByTestId('commit-turn').click();
    await expect(host.getByTestId('board-cell-1-0').locator('[data-color="B"]')).toBeVisible();
    await expect(host.getByTestId('board-cell-2-0').locator('[data-color="C"]')).toBeVisible();
    await guest.reload();
    await expect(guest.getByTestId('board-cell-2-0').locator('[data-color="C"]')).toBeVisible();
    await host.getByTestId('challenge').click();
    await expect(guest.getByTestId('submit-proof')).toBeVisible();
    await guest.getByTestId('forfeit').click();
    await guest.getByTestId('confirm-forfeit').click();
    await expect(host.getByTestId('winner')).toHaveText('Ada');
    await expect(guest.getByTestId('winner')).toHaveText('Ada');
    expect((await snapshot(host)).phase).toBe('finished');
  } finally { await close(); }
});

test('arena editor preserves shape, predefined colors, and skipper order privilege', async ({ browser }) => {
  const { host, guest, close } = await devices(browser);
  try {
    await start(host, guest);
    await expect(host.getByTestId('arena-size')).toHaveValue('32');
    await host.getByTestId('arena-size').selectOption('9');
    await host.getByTestId('arena-name').fill('The corner cut');
    await host.getByRole('button', { name: 'Toggle tile', exact: true }).click();
    await host.getByTestId('board-cell-8-8').click();
    await host.getByRole('button', { name: 'Place color', exact: true }).click();
    await host.getByTestId('color-Z').click();
    await host.getByTestId('board-cell-0-0').click();
    await host.getByTestId('board-cell-5-0').click();
    await host.getByTestId('submit-arena').click();
    await guest.getByTestId('skip-arena').click();
    const hostSession = await session(host);
    await guest.getByTestId(`choose-first-${hostSession.playerId}`).click();
    await expect(host.getByRole('heading', { name: 'The corner cut', exact: true })).toBeVisible();
    await expect(host.getByTestId('board-cell-8-8')).toBeDisabled();
    await expect(host.getByTestId('board-cell-0-0').locator('[data-color="Z"]')).toBeVisible();
    await expect(host.getByTestId('board-cell-5-0').locator('[data-color="Z"]')).toBeVisible();
    await host.screenshot({ path: test.info().outputPath('checkerboard-arena.png'), fullPage: true });
    const room = await snapshot(host);
    expect(room.arena!.cells).toHaveLength(80);
    expect(room.pieces).toHaveLength(2);
    expect(room.chooserId).toBe((await session(guest)).playerId);
  } finally { await close(); }
});

test('draws, saves and submits a valid proof through the UI', async ({ browser }) => {
  const { host, guest, close } = await devices(browser, true, true);
  try {
    await start(host, guest);
    const arena = createSquareArena(9, 'Proof practice');
    arena.pieces = [{ x: 0, y: 0, color: 'A' }, { x: 5, y: 0, color: 'A' }];
    await setupArena(host, guest, arena);
    await host.getByTestId('color-B').click();
    await host.getByTestId('board-cell-0-1').click();
    await host.getByTestId('commit-turn').click();
    await guest.getByTestId('challenge').click();
    await host.getByTestId('color-B').click();
    await host.getByTestId('place-partner').click();
    await host.getByTestId('board-cell-5-1').click();
    await host.getByTestId('draw-path').click();
    for (let x = 0; x < 6; x++) await host.getByTestId(`board-cell-${x}-1`).click();
    await host.getByTestId('color-A').click();
    for (let x = 0; x < 6; x++) await host.getByTestId(`board-cell-${x}-0`).click();
    await host.getByTestId('save-proof').click();
    await expect(guest.getByTestId('board-cell-5-1').locator('[data-color="B"]')).toBeVisible();
    await host.screenshot({ path: test.info().outputPath('mobile-proof.png'), fullPage: true });
    await host.reload();
    await expect(host.getByTestId('board-cell-5-1').locator('[data-color="B"]')).toBeVisible();
    await expect(host.locator('.path-overlay polyline')).toHaveCount(2);
    await host.getByTestId('submit-proof').click();
    await expect(host.getByTestId('winner')).toHaveText('Ada');
    await expect(guest.getByTestId('winner')).toHaveText('Ada');
    await host.getByTestId('open-replay').click();
    await expect(host.getByTestId('replay-caption')).toContainText('revision');
    await expect(host.locator('[aria-label="Game replay"] .path-overlay polyline')).toHaveCount(2);
    const finalIndex = Number(await host.getByTestId('replay-slider').inputValue());
    await host.getByTestId('replay-previous').click();
    await expect(host.getByTestId('replay-slider')).toHaveValue(String(finalIndex - 1));
  } finally { await close(); }
});

test('two ready players can submit arenas concurrently and reach order choice', async ({ browser }) => {
  const { host, guest, close } = await devices(browser);
  try {
    await Promise.all([
      host.getByTestId('ready-toggle').click(),
      guest.getByTestId('ready-toggle').click(),
    ]);
    await expect(host.getByTestId('start-game')).toBeEnabled();
    await host.getByTestId('start-game').click();
    await expect(host.getByTestId('skip-arena')).toBeVisible();
    await Promise.all([
      host.getByTestId('skip-arena').click(),
      guest.getByTestId('skip-arena').click(),
    ]);
    await expect(host.getByRole('heading', { name: /chooses who starts|choose who starts/i })).toBeVisible();
    await expect(guest.getByRole('heading', { name: /chooses who starts|choose who starts/i })).toBeVisible();
    await expect(host.getByTestId('server-error')).toHaveCount(0);
    await expect(guest.getByTestId('server-error')).toHaveCount(0);
    expect((await snapshot(host)).phase).toBe('order_choice');
  } finally { await close(); }
});

test('three devices continue after elimination with node recovery until one survivor', async ({ browser }) => {
  const { host, guest, close } = await devices(browser);
  const thirdContext = await browser.newContext();
  const third = await thirdContext.newPage();
  try {
    const hostSession = await session(host);
    const response = await third.request.post(`/api/rooms/${hostSession.code}/join`, { data: { name: 'Grace' } });
    expect(response.status()).toBe(201);
    const joined = await response.json();
    await third.addInitScript(({ code, playerId, token }) => {
      localStorage.setItem('color-link.session.v1', JSON.stringify({ code, playerId, token }));
    }, { code: hostSession.code, playerId: joined.playerId, token: joined.token });
    await third.goto('/');
    await expect(third.getByTestId('ready-toggle')).toBeVisible();
    await third.getByTestId('ready-toggle').click();
    await start(host, guest);
    const arena = createSquareArena(5, 'Three-way arena');
    arena.pieces = [{ x: 0, y: 0, color: 'A' }, { x: 4, y: 0, color: 'A' }];
    await command(host, { type: 'submit_arena', arena });
    await command(guest, { type: 'submit_arena', arena: null });
    const selected = await command(third, { type: 'submit_arena', arena: null });
    const chooser = selected.chooserId === (await session(guest)).playerId ? guest : third;
    await chooser.getByTestId(`choose-first-${hostSession.playerId}`).click();
    await host.getByTestId('color-B').click();
    await host.getByTestId('board-cell-0-1').click();
    await host.getByTestId('commit-turn').click();
    await guest.getByTestId('challenge').click();
    await host.getByTestId('forfeit').click();
    await host.getByTestId('confirm-forfeit').click();
    await expect(third.getByTestId('commit-recovery')).toBeVisible();
    await expect(host.getByTestId('winner')).toHaveCount(0);
    await third.getByTestId('board-cell-0-0').click();
    await third.getByTestId('board-cell-0-1').click();
    await third.getByTestId('commit-recovery').click();
    await expect(third.getByTestId('commit-turn')).toBeVisible();
    await third.getByTestId('color-A').click();
    await third.getByTestId('board-cell-0-0').click();
    await third.getByTestId('color-B').click();
    await third.getByTestId('board-cell-0-1').click();
    await third.getByTestId('commit-turn').click();
    await expect(guest.getByTestId('board-cell-0-1').locator('[data-color="B"]')).toBeVisible();
    await guest.getByTestId('forfeit').click();
    await guest.getByTestId('confirm-forfeit').click();
    await expect(third.getByTestId('winner')).toHaveText('Grace');
    await expect(host.getByTestId('winner')).toHaveText('Grace');
  } finally { await thirdContext.close(); await close(); }
});

test('rejects direct off-map commands without changing the board', async ({ browser }) => {
  const { host, guest, close } = await devices(browser);
  try {
    await start(host, guest);
    const arena = createSquareArena(5);
    arena.cells = arena.cells.filter(cell => cell.x !== 4 || cell.y !== 4);
    await setupArena(host, guest, arena);
    const credentials = await session(host);
    const room = await snapshot(host);
    const response = await host.request.post(`/api/rooms/${credentials.code}/commands`, {
      headers: { authorization: `Bearer ${credentials.token}` },
      data: { commandId: crypto.randomUUID(), expectedRevision: room.revision, action: { type: 'place', pieces: [{ x: 4, y: 4, color: 'A' }] } },
    });
    expect(response.status()).toBe(400);
    expect((await snapshot(host)).revision).toBe(room.revision);
    await expect(host.getByTestId('board-cell-4-4')).toBeDisabled();
    await command(guest, { type: 'forfeit' });
    await expect(host.getByTestId('winner')).toHaveText('Ada');
  } finally { await close(); }
});

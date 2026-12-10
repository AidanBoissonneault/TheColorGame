import { test, expect, type Page } from '@playwright/test';
import { createSquareArena } from '@color-link/shared';
import { chooseColor, command, devices, forfeitAndConfirm, forfeitButton, joinedPlayer, session, snapshot, start } from './helpers';

async function assertNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content, `document width ${dimensions.content}px exceeds viewport ${dimensions.viewport}px`).toBeLessThanOrEqual(dimensions.viewport);
}

async function assertNoDocumentOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    documentWidth: document.documentElement.scrollWidth,
    documentHeight: document.documentElement.scrollHeight,
  }));
  expect(dimensions.documentWidth, 'active room view should not scroll horizontally').toBeLessThanOrEqual(dimensions.viewportWidth + 1);
  expect(dimensions.documentHeight, 'active room view should not scroll vertically').toBeLessThanOrEqual(dimensions.viewportHeight + 1);
}

async function assertBoardFits(page: Page, size = 16) {
  const topLeft = await page.getByTestId('board-cell-0-0').boundingBox();
  const bottomRight = await page.getByTestId(`board-cell-${size - 1}-${size - 1}`).boundingBox();
  expect(topLeft).not.toBeNull();
  expect(bottomRight).not.toBeNull();
  const viewport = page.viewportSize()!;
  expect(topLeft!.x).toBeGreaterThanOrEqual(0);
  expect(topLeft!.y).toBeGreaterThanOrEqual(0);
  expect(bottomRight!.x + bottomRight!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(bottomRight!.y + bottomRight!.height).toBeLessThanOrEqual(viewport.height + 1);
  const dock = await page.getByTestId('room-bottom-dock').boundingBox();
  expect(dock).not.toBeNull();
  expect(bottomRight!.y + bottomRight!.height).toBeLessThanOrEqual(dock!.y + 1);
  await expect(page.locator('.zoom-control')).toHaveCount(0);
  const scroll = await page.locator('.board-scroll').evaluate(element => ({
    clientWidth: element.clientWidth, scrollWidth: element.scrollWidth,
    clientHeight: element.clientHeight, scrollHeight: element.scrollHeight,
  }));
  expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth + 1);
  expect(scroll.scrollHeight).toBeLessThanOrEqual(scroll.clientHeight + 1);
  for (const selector of ['[data-testid="phase-controls"]', '.phase-controls-panel', '.shape-editor']) {
    const controls = page.locator(selector);
    if (await controls.count()) {
      const panelScroll = await controls.evaluate(element => ({ client: element.clientHeight, scroll: element.scrollHeight }));
      expect(panelScroll.scroll, `${selector} must fit without an internal scroll area`).toBeLessThanOrEqual(panelScroll.client + 1);
    }
  }
  await assertNoDocumentOverflow(page);
}

async function assertRoomControlsAreTouchSized(page: Page) {
  const short = await page.locator('button:not(.board-cell), input:not([type="hidden"]), select').evaluateAll(elements => elements.filter(element => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0 && rect.height < 44;
  }).map(element => ({ label: element.getAttribute('aria-label') ?? element.textContent?.trim(), height: element.getBoundingClientRect().height })));
  expect(short, `room controls under 44px high: ${JSON.stringify(short)}`).toEqual([]);
}

async function waitForResponsiveLayout(page: Page) {
  let previous = '';
  let stableSamples = 0;
  await expect.poll(async () => {
    const current = await page.evaluate(() => {
      const rect = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const bounds = element.getBoundingClientRect();
        return [bounds.x, bounds.y, bounds.width, bounds.height].map(value => Math.round(value * 4) / 4);
      };
      return JSON.stringify({
        viewport: [window.innerWidth, window.innerHeight],
        board: [rect('[data-testid="board-cell-0-0"]'), rect('[data-testid="board-cell-15-15"]')],
        dock: rect('[data-testid="room-bottom-dock"]'),
      });
    });
    if (current === previous) stableSamples += 1;
    else {
      previous = current;
      stableSamples = 0;
    }
    return stableSamples;
  }, { timeout: 2_000, intervals: [25, 50, 100] }).toBeGreaterThanOrEqual(2);
}

async function assertPhoneSizesFit(page: Page, actions: string[] = []) {
  const phaseByAction: Record<string, string> = {
    'submit-arena': 'editor',
    'commit-turn': 'game',
    'open-token-picker': 'proof',
    'commit-recovery': 'recovery',
  };
  const phase = phaseByAction[actions[0] ?? ''] ?? actions[0] ?? 'board';
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(viewport.width);
    await waitForResponsiveLayout(page);
    await assertBoardFits(page);
    for (const action of actions) await expect(action === 'forfeit' ? forfeitButton(page) : page.getByTestId(action)).toBeInViewport({ ratio: 1 });
    await assertRoomControlsAreTouchSized(page);
    await page.screenshot({ path: test.info().outputPath(`mobile-${phase}-${viewport.width}x${viewport.height}.png`) });
  }
}

async function assertTouchTargets(page: Page) {
  const shortTargets = await page.locator('button, input:not([type="hidden"]), select, .legal-links a, .legal-back').evaluateAll(elements =>
    elements.filter(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0 && rect.height < 44;
    }).map(element => ({ text: element.textContent?.trim(), tag: element.tagName, height: element.getBoundingClientRect().height })),
  );
  expect(shortTargets, `interactive targets under 44px high: ${JSON.stringify(shortTargets)}`).toEqual([]);
}

test('desktop lobby shows side-by-side create and join cards, with rules below', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page).toHaveTitle('The Color Game ByAidan');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Color Game ByAidan');
  const cards = page.locator('.menu-options > .panel');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0).getByRole('heading', { name: 'Create room' })).toBeVisible();
  await expect(cards.nth(1).getByRole('heading', { name: 'Join room' })).toBeVisible();
  const [create, join, rules] = await Promise.all([
    cards.nth(0).boundingBox(),
    cards.nth(1).boundingBox(),
    page.getByRole('region', { name: 'Game rules' }).boundingBox(),
  ]);
  expect(create).not.toBeNull();
  expect(join).not.toBeNull();
  expect(rules).not.toBeNull();
  expect(Math.abs(create!.y - join!.y)).toBeLessThanOrEqual(1);
  expect(create!.x + create!.width).toBeLessThan(join!.x);
  expect(rules!.y).toBeGreaterThanOrEqual(Math.max(create!.y + create!.height, join!.y + join!.height));
  await page.screenshot({ path: test.info().outputPath('desktop-menu.png'), fullPage: true });
});

test('mobile lobby and legal pages fit the viewport and keep controls usable', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  try {
    await page.goto('/');
    await expect(page).toHaveTitle('The Color Game ByAidan');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Color Game ByAidan');
    expect(await page.locator('body').evaluate(element => getComputedStyle(element).overflowY)).not.toBe('hidden');
    const cards = page.locator('.menu-options > .panel');
    await expect(cards).toHaveCount(2);
    const [create, join, rules] = await Promise.all([
      cards.nth(0).boundingBox(),
      cards.nth(1).boundingBox(),
      page.getByRole('region', { name: 'Game rules' }).boundingBox(),
    ]);
    expect(create).not.toBeNull();
    expect(join).not.toBeNull();
    expect(rules).not.toBeNull();
    expect(join!.y).toBeGreaterThan(create!.y + create!.height);
    expect(rules!.y).toBeGreaterThanOrEqual(join!.y + join!.height);
    await assertNoHorizontalOverflow(page);
    await assertTouchTargets(page);
    await page.screenshot({ path: test.info().outputPath('mobile-menu-390.png'), fullPage: true });

    await page.setViewportSize({ width: 320, height: 780 });
    await expect.poll(() => page.evaluate(() => document.documentElement.clientWidth)).toBe(320);
    await assertNoHorizontalOverflow(page);
    const narrowCards = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox()]);
    expect(narrowCards[1]!.y).toBeGreaterThan(narrowCards[0]!.y + narrowCards[0]!.height);
    await assertTouchTargets(page);

    for (const [path, heading] of [['/privacy', 'Privacy policy'], ['/terms', 'Terms of use']] as const) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      const title = page.getByRole('heading', { level: 1, name: heading, exact: true });
      await expect(title).toBeVisible();
      const titleFontSize = await title.evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize));
      expect(titleFontSize).toBeGreaterThanOrEqual(20);
      await expect(page.locator('a[href="mailto:aidanboissonneault@gmail.com"]').first()).toBeVisible();
      await expect(page.locator('body')).not.toContainText(/lorem ipsum|example\.com|TODO|your email/i);
      expect(await page.locator('body').evaluate(element => getComputedStyle(element).overflowY)).not.toBe('hidden');
      await assertNoHorizontalOverflow(page);
      await assertTouchTargets(page);
    }
  } finally {
    await context.close();
  }
});

test('mobile editor, game, proof, and recovery keep a full 16 by 16 board in one viewport', async ({ browser }) => {
  const { host, guest, close } = await devices(browser, true, true);
  const third = await joinedPlayer(browser, (await session(host)).code, 'Grace', true);
  try {
    for (const page of [host, guest, third.page]) await page.setViewportSize({ width: 320, height: 568 });
    await third.page.getByTestId('ready-toggle').click();
    await start(host, guest);
    await expect(host.getByTestId('arena-size')).toHaveValue('16');
    await assertPhoneSizesFit(host, ['submit-arena', 'undo-shape-stroke']);
    await host.getByTestId('submit-arena').click();
    await guest.getByTestId('skip-arena').click();
    await expect.poll(async () => Object.keys((await snapshot(guest)).submissions).length).toBe(2);
    const hostId = (await session(host)).playerId;
    const selected = await command(third.page, { type: 'submit_arena', arena: null });
    const chooser = selected.chooserId === (await session(guest)).playerId ? guest : third.page;
    await chooser.getByTestId(`choose-first-${hostId}`).click();

    await expect(host.getByTestId('turn-hud')).toBeVisible();
    await expect(host.getByTestId('countdown')).toBeVisible();
    await expect(host.getByTestId('room-bottom-dock')).toBeVisible();
    await expect(host.locator('.site-header')).toBeHidden();
    const hud = await host.getByTestId('turn-hud').boundingBox();
    expect(hud).not.toBeNull();
    expect(hud!.x).toBeLessThanOrEqual(16);
    expect(hud!.y).toBeLessThan(80);
    await assertPhoneSizesFit(host, ['commit-turn', 'open-token-picker', 'challenge', 'forfeit']);

    await host.getByTestId('open-token-picker').click();
    const dialog = host.getByTestId('token-picker-dialog');
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBeTruthy();
    expect(await host.locator('body').evaluate(element => getComputedStyle(element).overflowY)).toBe('hidden');
    await assertRoomControlsAreTouchSized(host);
    await host.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(host.getByTestId('open-token-picker')).toBeFocused();
    await host.getByTestId('open-token-picker').click();
    await expect(dialog).toBeVisible();
    await host.getByTestId('token-picker-backdrop').click({ position: { x: 4, y: 4 }, force: true });
    await expect(dialog).toBeHidden();
    expect(await host.locator('body').evaluate(element => getComputedStyle(element).overflowY)).not.toBe('hidden');

    await chooseColor(host, 'A');
    await host.getByTestId('board-cell-0-0').click();
    await host.getByTestId('commit-turn').click();
    await chooseColor(guest, 'A');
    await guest.getByTestId('board-cell-15-0').click();
    await chooseColor(guest, 'B');
    await guest.getByTestId('board-cell-0-1').click();
    await guest.getByTestId('commit-turn').click();
    await third.page.getByTestId('challenge').click();
    await expect(guest.getByTestId('submit-proof')).toBeVisible();
    await assertPhoneSizesFit(guest, ['open-token-picker', 'draw-path', 'submit-proof', 'save-proof', 'forfeit']);
    await forfeitAndConfirm(guest);
    await expect(host.getByTestId('commit-recovery')).toBeVisible();
    await assertPhoneSizesFit(host, ['commit-recovery', 'forfeit']);
    await host.setViewportSize({ width: 320, height: 568 });
    await forfeitAndConfirm(host);
    await expect(third.page.getByTestId('winner')).toHaveText('Grace');
  } finally {
    await third.close();
    await close();
  }
});

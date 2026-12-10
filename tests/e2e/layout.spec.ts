import { test, expect, type Page } from '@playwright/test';

async function assertNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content, `document width ${dimensions.content}px exceeds viewport ${dimensions.viewport}px`).toBeLessThanOrEqual(dimensions.viewport);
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
      await assertNoHorizontalOverflow(page);
      await assertTouchTargets(page);
    }
  } finally {
    await context.close();
  }
});

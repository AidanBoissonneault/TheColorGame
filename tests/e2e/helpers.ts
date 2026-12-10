import { expect, type Browser, type Page } from '@playwright/test';
import type { Arena, GameAction, RoomState } from '@color-link/shared';

export interface DeviceSession { code: string; playerId: string; token: string }
export async function session(page: Page): Promise<DeviceSession> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('color-link.session.v1')!));
}
export async function snapshot(page: Page): Promise<RoomState> {
  const credentials = await session(page);
  const response = await page.request.get(`/api/rooms/${credentials.code}`, { headers: { authorization: `Bearer ${credentials.token}` } });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).room;
}
export async function command(page: Page, action: GameAction): Promise<RoomState> {
  const credentials = await session(page);
  const room = await snapshot(page);
  const response = await page.request.post(`/api/rooms/${credentials.code}/commands`, {
    headers: { authorization: `Bearer ${credentials.token}` },
    data: { commandId: crypto.randomUUID(), expectedRevision: room.revision, action },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).room;
}
export async function devices(browser: Browser, mobile = false, hostMobile = false) {
  const mobileOptions = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } as const;
  const hostContext = await browser.newContext(hostMobile ? mobileOptions : {});
  const guestContext = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  await host.goto('/');
  await host.getByTestId('create-name').fill('Ada');
  await host.getByTestId('create-room').click();
  await expect(host.getByTestId('room-code')).toBeVisible();
  const code = await host.getByTestId('room-code').innerText();
  await guest.goto('/');
  await guest.getByTestId('join-name').fill('Lin');
  await guest.getByTestId('join-code').fill(code);
  await guest.getByTestId('join-room').click();
  await expect(guest.getByTestId('room-code')).toHaveText(code);
  await expect(host.getByText('Lin', { exact: true })).toBeVisible();
  return { host, guest, close: async () => { await hostContext.close(); await guestContext.close(); } };
}
export async function start(host: Page, guest: Page) {
  await host.getByTestId('ready-toggle').click();
  await guest.getByTestId('ready-toggle').click();
  await expect(host.getByTestId('start-game')).toBeEnabled();
  await host.getByTestId('start-game').click();
  await expect(host.getByTestId('skip-arena')).toBeVisible();
  await expect(guest.getByTestId('skip-arena')).toBeVisible();
}
export async function setupArena(host: Page, guest: Page, arena: Arena | null) {
  await command(host, { type: 'submit_arena', arena });
  const room = await command(guest, { type: 'submit_arena', arena: null });
  const hostSession = await session(host);
  const chooser = room.chooserId === hostSession.playerId ? host : guest;
  await expect(chooser.getByTestId(`choose-first-${hostSession.playerId}`)).toBeVisible();
  await chooser.getByTestId(`choose-first-${hostSession.playerId}`).click();
}

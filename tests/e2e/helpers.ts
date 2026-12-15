import { expect, type Browser, type Page } from "@playwright/test";
import type { Arena } from "@byaidan/sdk/board";
import type { GameAction, RoomState } from "../../apps/the-color-game/src/room";

export interface DeviceSession {
  code: string;
  playerId: string;
  token: string;
}
let testContextNumber = 0;

function contextOptions(mobile = false) {
  const target = process.env.GAME_BASE_URL ?? "http://localhost:8788";
  const url = new URL(target);
  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const localE2E =
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "::1"].includes(hostname) &&
    url.port === "8788";
  const options = mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : {};
  if (!localE2E) return options;

  // Local Workers tests share an IP and can hit the production 30-request lobby limit
  // when many simulated devices are created quickly. Give each local-only context a
  // documentation-range client address; remote/production runs keep real headers.
  testContextNumber += 1;
  return {
    ...options,
    extraHTTPHeaders: {
      "CF-Connecting-IP": `2001:db8::${testContextNumber.toString(16)}`,
    },
  };
}

export const forfeitButton = (page: Page) => page.getByTestId("forfeit");
export const confirmForfeitButton = (page: Page) =>
  page.getByTestId("confirm-forfeit");
export async function forfeitAndConfirm(page: Page) {
  if (!(await forfeitButton(page).isVisible()))
    await page.getByLabel("Game options").click();
  await forfeitButton(page).click();
  await expect(confirmForfeitButton(page)).toBeInViewport({ ratio: 1 });
  await confirmForfeitButton(page).click();
}
export async function session(page: Page): Promise<DeviceSession> {
  return page.evaluate(() =>
    JSON.parse(localStorage.getItem("games.v1.color." + localStorage.getItem("games.v1.color.last"))!),
  );
}

export async function chooseColor(page: Page, color: string) {
  const openPicker = page.getByTestId("open-token-picker");
  const picker = page.getByTestId("token-picker-dialog");
  const token = page.getByTestId(`color-${color}`);
  await expect
    .poll(
      async () => (await openPicker.isVisible()) || (await token.isVisible()),
    )
    .toBe(true);
  const mobilePicker = await openPicker.isVisible();
  if (mobilePicker && !(await picker.isVisible())) {
    await openPicker.click();
    await expect(picker).toBeVisible();
  }
  await token.click();
  if (mobilePicker) await expect(picker).toBeHidden();
}

export async function openTokenPicker(page: Page) {
  const openPicker = page.getByTestId("open-token-picker");
  const picker = page.getByTestId("token-picker-dialog");
  const inlineToken = page.getByTestId("color-A");
  await expect
    .poll(
      async () =>
        (await openPicker.isVisible()) || (await inlineToken.isVisible()),
    )
    .toBe(true);
  if ((await openPicker.isVisible()) && !(await picker.isVisible()))
    await openPicker.click();
  await expect
    .poll(() =>
      picker.evaluate((element) =>
        element
          .getAnimations()
          .every((animation) => animation.playState === "finished"),
      ),
    )
    .toBe(true);
}

export async function boardCellCenter(page: Page, x: number, y: number) {
  const bounds = await page.getByTestId(`board-cell-${x}-${y}`).boundingBox();
  expect(bounds, `board cell ${x},${y} should be visible`).not.toBeNull();
  return {
    x: bounds!.x + bounds!.width / 2,
    y: bounds!.y + bounds!.height / 2,
  };
}

export async function mouseDragCells(
  page: Page,
  cells: Array<{ x: number; y: number }>,
) {
  const [first, ...rest] = cells;
  if (!first) throw new Error("A pointer stroke needs at least one cell.");
  const start = await boardCellCenter(page, first.x, first.y);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const cell of rest) {
    const center = await boardCellCenter(page, cell.x, cell.y);
    await page.mouse.move(center.x, center.y, { steps: 1 });
  }
  await page.mouse.up();
}

export async function mouseDragFromColor(
  page: Page,
  color: string,
  cells: Array<{ x: number; y: number }>,
  endOutsideBoard = false,
) {
  await openTokenPicker(page);
  const source = await page.getByTestId(`color-${color}`).boundingBox();
  expect(source, `color ${color} token should be visible`).not.toBeNull();
  await page.mouse.move(
    source!.x + source!.width / 2,
    source!.y + source!.height / 2,
  );
  await page.mouse.down();
  for (const cell of cells) {
    const center = await boardCellCenter(page, cell.x, cell.y);
    await page.mouse.move(center.x, center.y, { steps: 1 });
  }
  if (endOutsideBoard) {
    const board = await page.getByTestId("board-stage").boundingBox();
    expect(board).not.toBeNull();
    await page.mouse.move(
      board!.x + board!.width + 12,
      board!.y + board!.height / 2,
      { steps: 1 },
    );
  }
  await page.mouse.up();
}

export async function touchDragFromColor(
  page: Page,
  color: string,
  cells: Array<{ x: number; y: number }>,
  endOutsideBoard = false,
) {
  await openTokenPicker(page);
  const source = await page.getByTestId(`color-${color}`).boundingBox();
  expect(source, `color ${color} token should be visible`).not.toBeNull();
  const client = await page.context().newCDPSession(page);
  try {
    await client.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 1,
    });
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        {
          x: source!.x + source!.width / 2,
          y: source!.y + source!.height / 2,
          id: 1,
        },
      ],
    });
    for (const cell of cells) {
      const center = await boardCellCenter(page, cell.x, cell.y);
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: center.x, y: center.y, id: 1 }],
      });
    }
    if (endOutsideBoard) {
      const board = await page.getByTestId("board-stage").boundingBox();
      expect(board).not.toBeNull();
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          {
            x: board!.x + board!.width + 12,
            y: board!.y + board!.height / 2,
            id: 1,
          },
        ],
      });
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await client.detach();
  }
}

/** Dispatch a continuous Chromium touch gesture, including a single long jump when requested. */
export async function touchDragCells(
  page: Page,
  cells: Array<{ x: number; y: number }>,
) {
  const [first, ...rest] = cells;
  if (!first) throw new Error("A touch stroke needs at least one cell.");
  const client = await page.context().newCDPSession(page);
  try {
    await client.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 1,
    });
    const start = await boardCellCenter(page, first.x, first.y);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: start.x, y: start.y, id: 1 }],
    });
    for (const cell of rest) {
      const center = await boardCellCenter(page, cell.x, cell.y);
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: center.x, y: center.y, id: 1 }],
      });
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await client.detach();
  }
}
export async function snapshot(page: Page): Promise<RoomState> {
  const credentials = await session(page);
  const response = await page.request.get(`/api/rooms/${credentials.code}`, {
    headers: { authorization: `Bearer ${credentials.token}` },
  });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).room;
}
export async function command(
  page: Page,
  action: GameAction,
): Promise<RoomState> {
  const credentials = await session(page);
  const room = await snapshot(page);
  const response = await page.request.post(
    `/api/rooms/${credentials.code}/commands`,
    {
      headers: { authorization: `Bearer ${credentials.token}` },
      data: {
        commandId: crypto.randomUUID(),
        expectedRevision: room.revision,
        action,
      },
    },
  );
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).room;
}
export async function devices(
  browser: Browser,
  mobile = false,
  hostMobile = false,
) {
  const hostContext = await browser.newContext(contextOptions(hostMobile));
  const guestContext = await browser.newContext(contextOptions(mobile));
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  await host.goto("/color");
  await host.getByTestId("create-name").fill("Ada");
  await host.getByTestId("create-room").click();
  await expect(host.getByTestId("room-code")).toBeVisible();
  const code = (await host.getByTestId("room-code").textContent())!;
  await guest.goto("/color");
  await guest.getByTestId("join-tab").click();
  await guest.getByTestId("join-name").fill("Lin");
  await guest.getByTestId("join-code").fill(code);
  await guest.getByTestId("join-room").click();
  await expect(guest.getByTestId("room-code")).toHaveText(code);
  await expect
    .poll(() =>
      host.getByText("Lin", { exact: true }).evaluateAll((elements) =>
        elements.some((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            rect.width > 0 &&
            rect.height > 0
          );
        }),
      ),
    )
    .toBe(true);
  return {
    host,
    guest,
    close: async () => {
      await hostContext.close();
      await guestContext.close();
    },
  };
}

export async function joinedPlayer(
  browser: Browser,
  code: string,
  name: string,
  mobile = false,
) {
  const context = await browser.newContext(contextOptions(mobile));
  const page = await context.newPage();
  await page.goto("/color");
  await page.getByTestId("join-tab").click();
  await page.getByTestId("join-name").fill(name);
  await page.getByTestId("join-code").fill(code);
  await page.getByTestId("join-room").click();
  await expect(page.getByTestId("room-code")).toHaveText(code);
  return { page, close: () => context.close() };
}
export async function start(host: Page, guest: Page) {
  await host.getByTestId("ready-toggle").click();
  await guest.getByTestId("ready-toggle").click();
  await expect(host.getByTestId("start-game")).toBeEnabled();
  await host.getByTestId("start-game").click();
  await expect(host.getByTestId("skip-arena")).toBeVisible();
  await expect(guest.getByTestId("skip-arena")).toBeVisible();
}
export async function setupArena(host: Page, guest: Page, arena: Arena | null) {
  await command(host, { type: "submit_arena", arena });
  const room = await command(guest, { type: "submit_arena", arena: null });
  const hostSession = await session(host);
  const chooser = room.chooserId === hostSession.playerId ? host : guest;
  await expect(
    chooser.getByTestId(`choose-first-${hostSession.playerId}`),
  ).toBeVisible();
  await chooser.getByTestId(`choose-first-${hostSession.playerId}`).click();
}

export async function turnTool(page: Page, id: string) {
  const button = page.getByTestId(id);
  await expect(button).toBeAttached();
  if (!(await button.isVisible()))
    await page.getByLabel("Game options").click();
  await button.click();
}

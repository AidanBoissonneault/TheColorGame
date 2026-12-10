import { test, expect } from "@playwright/test";
import { createSquareArena } from "@color-link/shared";
import {
  chooseColor,
  devices,
  mouseDragCells,
  mouseDragFromColor,
  setupArena,
  snapshot,
  turnTool,
  session,
  forfeitAndConfirm,
} from "./helpers";

test("a shared viewer screen follows the game live without joining the player roster", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const viewer = await context.newPage();
  try {
    const before = await snapshot(host);
    await viewer.goto("/");
    await viewer.getByTestId("watch-tab").click();
    await expect(viewer.getByTestId("join-name")).toHaveCount(0);
    await viewer.getByTestId("join-code").fill(before.code);
    await viewer.getByTestId("watch-room").click();
    await expect(viewer.getByTestId("viewer-screen")).toBeVisible();
    expect((await snapshot(host)).revision).toBe(before.revision);
    await expect(viewer.locator(".player-list li")).toHaveCount(2);
    await expect(viewer.getByTestId("forfeit")).toHaveCount(0);
    await host.getByTestId("start-game").click();
    await expect(
      viewer.getByRole("heading", { name: "Players are shaping the arena" }),
    ).toBeVisible();
    await setupArena(host, guest, createSquareArena(6));
    await chooseColor(host, "A");
    await host.getByTestId("board-cell-0-0").click();
    await expect(
      viewer.getByTestId("board-cell-0-0").locator('[data-color="A"]'),
    ).toBeVisible();
    await expect(viewer.locator(".board-cell:not(:disabled)")).toHaveCount(0);
    await expect(viewer.getByTestId("commit-turn")).toHaveCount(0);
    expect((await snapshot(host)).players).toHaveLength(2);
    const identity = await session(viewer);
    const denied = await viewer.request.post(
      `/api/rooms/${identity.code}/commands`,
      {
        headers: { authorization: `Bearer ${identity.token}` },
        data: {
          commandId: crypto.randomUUID(),
          expectedRevision: (await snapshot(host)).revision,
          action: { type: "ready", ready: true },
        },
      },
    );
    expect(denied.status()).toBe(403);
    await viewer.reload();
    await expect(viewer.getByTestId("viewer-screen")).toBeVisible();
    await expect(
      viewer.getByTestId("board-cell-0-0").locator('[data-color="A"]'),
    ).toBeVisible();
    await host.getByTestId("commit-turn").click();
    await expect(
      viewer.getByRole("heading", { name: "Lin's turn" }),
    ).toBeVisible();
    await expect
      .poll(() =>
        viewer
          .getByTestId("viewer-screen")
          .evaluate((element) =>
            element
              .getAnimations()
              .every((animation) => animation.playState === "finished"),
          ),
      )
      .toBe(true);
    await viewer.screenshot({
      path: test.info().outputPath("shared-viewer-desktop.png"),
    });
    await forfeitAndConfirm(guest);
    await expect(
      viewer.getByRole("heading", { name: "Ada wins!" }),
    ).toBeVisible();
    await viewer.getByTestId("leave-viewer").click();
    await expect(viewer.getByTestId("create-room")).toBeVisible();
    expect((await snapshot(host)).winnerId).toBe(
      (await session(host)).playerId,
    );
  } finally {
    await context.close();
    await close();
  }
});

test("the room menu keeps its frame when creating a lobby", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const before = await page.locator(".menu-card").boundingBox();
  await page.getByTestId("create-name").fill("Ada");
  await page.getByTestId("create-room").click();
  await expect(page.getByTestId("room-code")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".menu-card")
        .evaluate((element) => Math.round(element.getBoundingClientRect().y)),
    )
    .toBe(Math.round(before!.y));
  const after = await page.locator(".menu-card").boundingBox();
  expect(after!.x).toBe(before!.x);
  expect(after!.width).toBe(before!.width);
  const colors = await page
    .locator('[data-testid="room-code"] .slot-window')
    .evaluateAll((elements) =>
      elements.map((element) => getComputedStyle(element).color),
    );
  expect(new Set(colors).size).toBe(6);
  await expect(page.getByTestId("start-game")).toBeDisabled();
  await expect
    .poll(() =>
      page
        .locator(".slot-letter")
        .evaluateAll((elements) =>
          elements.every((element) =>
            element
              .getAnimations()
              .every((animation) => animation.playState === "finished"),
          ),
        ),
    )
    .toBe(true);
  await page.screenshot({ path: test.info().outputPath("desktop-lobby.png") });
});

test("cropped corner boards share drafts and proofs live, including reconnect and submission", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser, true, true);
  const displayContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const display = await displayContext.newPage();
  try {
    // Readiness remains optional for the host.
    await host.getByTestId("start-game").click();
    const arena = createSquareArena(16);
    arena.cells = arena.cells.filter(
      (cell) => cell.x >= 2 && cell.x < 8 && cell.y >= 3 && cell.y < 9,
    );
    await setupArena(host, guest, arena);
    await display.goto("/");
    await display.getByTestId("watch-tab").click();
    await display.getByTestId("join-code").fill((await session(host)).code);
    await display.getByTestId("watch-room").click();
    await expect(display.getByTestId("viewer-screen")).toBeVisible();
    await expect(host.locator(".board-cell")).toHaveCount(36);
    await expect(host.getByTestId("board-cell-2-3")).toHaveCSS(
      "background-color",
      "rgb(222, 222, 217)",
    );
    await expect(host.getByTestId("board-cell-3-3")).toHaveCSS(
      "background-color",
      "rgb(245, 245, 241)",
    );
    await expect(host.getByTestId("board-cell-0-0")).toHaveCount(0);
    await expect(host.locator(".arena-name")).toHaveCount(0);
    await host.getByLabel("Game options").click();
    await host.getByTestId("corner-view").click();
    await expect(host.getByTestId("corner-view")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect
      .poll(() =>
        host
          .getByTestId("board-stage")
          .evaluate((element) =>
            element
              .getAnimations()
              .every((animation) => animation.playState === "finished"),
          ),
      )
      .toBe(true);

    await mouseDragFromColor(host, "A", [{ x: 2, y: 3 }]);
    await host.getByTestId("close-token-picker").click();
    await expect(
      guest.getByTestId("board-cell-2-3").locator('[data-color="A"]'),
    ).toBeVisible();
    await expect(
      host.getByTestId("board-cell-2-3").locator(".piece-layer"),
    ).toHaveCount(8);
    await expect(
      host.getByTestId("board-cell-2-3").locator(".piece-top"),
    ).toHaveCSS("border-radius", "50%");
    await host.screenshot({
      path: test.info().outputPath("round-token-corner.png"),
      animations: "disabled",
    });
    expect((await snapshot(host)).pieces).toHaveLength(0);
    await turnTool(host, "clear-draft");
    await expect(
      guest.getByTestId("board-cell-2-3").locator('[data-color="A"]'),
    ).toHaveCount(0);
    await chooseColor(host, "A");
    await host.getByTestId("board-cell-2-3").click();
    await host.getByTestId("commit-turn").click();
    await chooseColor(guest, "A");
    await guest.getByTestId("board-cell-7-3").click();
    await expect(
      host.getByTestId("board-cell-7-3").locator('[data-color="A"]'),
    ).toBeVisible();
    await chooseColor(guest, "B");
    await guest.getByTestId("board-cell-2-4").click();
    await guest.getByTestId("commit-turn").click();
    await host.getByTestId("open-token-picker").click();
    await expect(host.getByTestId("color-A")).toHaveCount(0);
    await host.keyboard.press("Escape");
    await host.getByLabel("Show turn order").click();
    await expect(
      host.locator(".turn-order-popover .player-list li"),
    ).toHaveCount(2);
    await host.getByLabel("Show turn order").click();
    await turnTool(host, "challenge");
    await expect(guest.getByTestId("submit-proof")).toBeVisible();
    await guest.getByLabel("Game options").click();
    await guest.getByTestId("corner-view").click();
    await expect
      .poll(() =>
        guest
          .getByTestId("board-stage")
          .evaluate((element) =>
            element
              .getAnimations()
              .every((animation) => animation.playState === "finished"),
          ),
      )
      .toBe(true);
    await turnTool(guest, "place-partner");
    await chooseColor(guest, "B");
    await guest.getByTestId("board-cell-7-4").click();
    await expect(
      host.getByTestId("board-cell-7-4").locator('[data-color="B"]'),
    ).toBeVisible();
    await turnTool(guest, "draw-path");
    await mouseDragCells(guest, [
      { x: 2, y: 3 },
      { x: 7, y: 3 },
    ]);
    await mouseDragCells(guest, [
      { x: 2, y: 4 },
      { x: 7, y: 4 },
    ]);
    await expect(host.locator(".path-rail")).toHaveCount(2);
    await expect(display.locator(".path-rail")).toHaveCount(2);
    await expect(
      display.getByTestId("board-cell-7-4").locator('[data-color="B"]'),
    ).toBeVisible();
    await expect(host.locator(".path-rail").first()).toHaveAttribute(
      "points",
      "2.5,3.5 3.5,3.5 4.5,3.5 5.5,3.5 6.5,3.5 7.5,3.5",
    );
    expect((await snapshot(host)).proof?.paths).toHaveLength(0);
    await host.reload();
    await expect(host.locator(".path-rail")).toHaveCount(2);
    await guest.screenshot({
      path: test.info().outputPath("corner-proof-phone.png"),
    });
    await guest.getByTestId("submit-proof").click();
    await expect(host.getByTestId("winner")).toHaveText("Lin");
    await expect(
      display.getByRole("heading", { name: "Lin wins!" }),
    ).toBeVisible();
    await expect(display.locator(".path-rail")).toHaveCount(2);
    await expect(host.locator(".path-rail")).toHaveCount(2);
    await expect(
      host.getByTestId("board-cell-7-4").locator('[data-color="B"]'),
    ).toBeVisible();
    await expect(host.getByTestId("server-error")).toHaveCount(0);
  } finally {
    await displayContext.close();
    await close();
  }
});

import { test, expect } from "@playwright/test";

test("practice camera and eight-seat betting on mobile", async ({ page }) => {
  await page.goto("/");
  await page.locator("a.poker").click();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await page.getByLabel("Opponents").selectOption({ label: "7" });
  await page.getByLabel("Unlimited").check();
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.locator(".overhead .grid button")).toHaveCount(16);
  await page.waitForTimeout(650);
  await page.screenshot({
    path: test.info().outputPath("memory.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByText("Flip cards").click();
  await expect(page.locator(".grid")).toHaveCount(0);
  await expect(page.locator(".seat")).toHaveCount(8);
  await page.waitForTimeout(700);
  await page.screenshot({
    path: test.info().outputPath("table.png"),
    fullPage: true,
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await page.locator(".bank").first().click();
  await expect(page.getByRole("dialog")).toContainText("Won from");
  await page.getByText("Back to table").click();
  await page.getByText("Overhead", { exact: true }).click();
  await expect(page.locator(".stage")).toHaveClass(/overhead/);
});
test("online private deal, simultaneous picks, betting and rejoin", async ({
  page,
  browser,
}) => {
  const other = await browser.newPage();
  await page.goto("/poker");
  await expect(page.locator("h1")).toContainText("Memory Hold'em");
  await page.getByLabel("Your name").fill("River");
  await expect(page.locator(".entry")).not.toHaveClass(/screen-enter-active/);
  const field = page.getByLabel("Your name");
  const position = () =>
    field.evaluate((el: HTMLElement) => [
      el.offsetLeft,
      el.offsetTop,
      el.offsetWidth,
      el.offsetHeight,
    ]);
  const before = await position();
  await page.locator(".segmented button").nth(1).click();
  await page.getByTestId("join-code").fill("abC");
  await expect(page.getByTestId("join-code")).toHaveValue("ABC");
  expect(await position()).toEqual(before);
  await page.locator(".segmented button").first().click();
  await expect(page.locator(".primary-panel form button")).toHaveText(
    "Create room",
  );
  await page
    .getByRole("button", { name: "Create room", exact: true })
    .last()
    .click();
  const code = (await page.getByTestId("room-code").textContent())!;
  await other.goto("/r/" + code);
  await other.getByLabel("Your name").fill("Sky");
  await other
    .getByRole("button", { name: "Join room", exact: true })
    .last()
    .click();
  await page.getByLabel("Memory (sec)").fill("5");
  await page.getByText("Deal cards").click();
  for (const p of [page, other])
    await expect(p.locator(".grid .equ-card")).toHaveCount(16);
  await expect(page.locator(".grid")).toHaveCount(0);
  await page.getByText("Call 10", { exact: true }).click();
  await other.getByText("Check", { exact: true }).click();
  await page.reload();
  await expect(page.locator(".slot .equ-card")).toHaveCount(3);
  await expect(
    page.locator(".seat:not(.self) [aria-label='Face down']"),
  ).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({
    path: test.info().outputPath("flop.png"),
    fullPage: true,
  });
  await other.getByText("All in", { exact: true }).click();
  await page.getByRole("button", { name: /Call all in/ }).click();
  await expect(page.locator(".river-row .equ-card")).toHaveCount(5);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(450);
  await page.screenshot({
    path: test.info().outputPath("river.png"),
    fullPage: true,
  });
  await Promise.all(
    [page, other].map(async (p) => {
      await p.getByLabel("Card 1", { exact: true }).click();
      await p.getByLabel("Card 4", { exact: true }).click();
      await p.getByText("Lock in 2").click();
    }),
  );
  await expect(page.locator(".controls.end")).toBeVisible();
  await page.waitForTimeout(700);
  for (const p of [page, other]) {
    await expect(p.locator(".pair .equ-card")).toHaveCount(4);
    await p.screenshot({
      path: test
        .info()
        .outputPath(p === page ? "mobile-showdown.png" : "showdown.png"),
      fullPage: true,
    });
  }
  // A split pot continues into the next hand.
  if (
    await page
      .locator("header strong")
      .filter({ hasText: /finished/i })
      .count()
  ) {
    await expect(page.getByTestId("play-again")).toBeVisible();
    await expect(other.getByTestId("winner")).toBeVisible();
    await page.getByTestId("open-replay").click();
    await expect(page.locator(".replay .stage")).toBeVisible();
    await page.getByText("Back to results").click();
    await page.getByTestId("play-again").click();
    await expect(other.getByTestId("room-code")).toHaveText(code);
    await other.getByText("Leave room").click();
    await expect(page.getByText("Waiting for players")).toBeVisible();
  }
  await other.close();
});

test("practice defeat offers replay and restarts with the same table settings", async ({
  page,
}) => {
  // Always draw the first remaining card. The bot remembers the straight flush.
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto("/poker");
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await page.getByLabel("Opponents").selectOption({ label: "1" });
  await page.getByLabel("Unlimited").check();
  await page.getByLabel("Starting chips").fill("100");
  await page.getByLabel("Big blind").fill("100");
  await page.getByText("Start practice").click();
  await page.getByText("Flip cards").click();
  await page.getByRole("button", { name: /Call all in/ }).click();
  for (const n of [15, 16])
    await page.getByLabel("Card " + n, { exact: true }).click();
  await page.getByText("Lock in 2").click();
  await expect(page.getByRole("heading", { name: "You lost" })).toBeVisible();
  await expect(page.getByTestId("watch-table")).toHaveCount(0);
  await page.getByText("Chip breakdown").click();
  await expect(
    page.locator("dialog tbody tr").first().locator("td").last(),
  ).toHaveText("100");
  await page.keyboard.press("Escape");
  await page.getByTestId("open-replay").click();
  await page.getByText("Next", { exact: true }).click();
  await expect(page.locator(".replay header strong")).toContainText("pre-flop");
  await page.getByText("Back to results").click();
  await page.getByTestId("play-again").click();
  await expect(page.getByText("Flip cards")).toBeVisible();
  await expect(page.locator(".seat")).toHaveCount(2);
  await expect(page.locator(".self .balance")).toHaveText("50");
});
test("eliminated online player can watch without acting and leave", async ({
  page,
}) => {
  const { create, apply, project, defaults } = await import(
    "../../apps/the-memory-holdem-game/src/game/engine"
  );
  const players = ["Alex", "Bea", "Cole"].map((name, seat) => ({
    id: name,
    name,
    seat,
    ready: true,
    eliminated: false,
  }));
  const room = create("online", "ABC", players[0]);
  room.players = players;
  const table = apply(
    room,
    "Alex",
    { type: "start", ...defaults },
    Date.now(),
    () => 0,
  );
  table.players[0].eliminated = true;
  Object.assign(table.seats[0], { folded: true, stack: 0, grid: [] });
  const snapshot = project(table, "Alex");
  await page.route("**/api/v1/games/poker/rooms", (route) =>
    route.fulfill({
      json: { room: snapshot, playerId: "Alex", token: "test" },
    }),
  );
  await page.route("**/rooms/ABC/ticket", (route) =>
    route.fulfill({ status: 503, json: { error: "Offline" } }),
  );
  await page.route("**/rooms/ABC/commands", (route) =>
    route.fulfill({
      json: {
        room: apply(
          snapshot,
          "Alex",
          route.request().postDataJSON().action,
          Date.now(),
          () => 0,
        ),
      },
    }),
  );
  await page.goto("/poker");
  await page.getByLabel("Your name").fill("Alex");
  await page.locator(".primary-panel form button").click();
  await page.getByTestId("watch-table").click();
  await expect(page.locator(".stage .seat")).toHaveCount(3);
  await expect(page.locator(".grid,.controls button")).toHaveCount(0);
  await page.getByText("Results", { exact: true }).click();
  await page.getByTestId("new-game").click();
  await expect(page.getByLabel("Your name")).toBeVisible();
});

test("mobile poker fits the viewport with one row of betting actions", async ({
  page,
}) => {
  await page.goto("/poker");
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await page.getByLabel("Opponents").selectOption({ label: "1" });
  await page.getByLabel("Unlimited").check();
  await page.getByText("Start practice").click();
  await expect(page.getByText("Flip cards")).toBeVisible();
  await expect(page.locator(".games-header")).toHaveCount(0);
  const sizes = [
    [320, 568],
    [390, 844],
    [568, 320],
    [667, 375],
    [844, 390],
  ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".grid button").last()).toBeInViewport({
      ratio: 0.99,
    });
    await expect(page.locator("footer")).toBeInViewport({ ratio: 0.99 });
  }
  await page.getByText("Flip cards").click();
  await expect(page.getByText("Your turn")).toBeVisible();
  await expect(page.locator(".grid")).toHaveCount(0);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(750);
    await page.screenshot({
      path: test.info().outputPath("actions-" + width + ".png"),
      fullPage: true,
    });
    const actions = page.locator(".controls button, .controls input");
    await expect(actions).toHaveCount(5);
    const tops = await actions.evaluateAll((nodes) =>
      nodes.map((n) => Math.round(n.getBoundingClientRect().top)),
    );
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(4);
    expect(
      await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
      ]),
    ).toEqual([width, height]);
  }
});

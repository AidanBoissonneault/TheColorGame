import { test, expect, type Page } from "@playwright/test";
import { colorHex, createSquareArena } from "@color-link/shared";
import {
  chooseColor,
  command,
  devices,
  forfeitAndConfirm,
  forfeitButton,
  joinedPlayer,
  session,
  snapshot,
  start,
  turnTool,
} from "./helpers";

async function assertNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(
    dimensions.content,
    `document width ${dimensions.content}px exceeds viewport ${dimensions.viewport}px`,
  ).toBeLessThanOrEqual(dimensions.viewport);
}

async function assertNoDocumentOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    documentWidth: document.documentElement.scrollWidth,
    documentHeight: document.documentElement.scrollHeight,
  }));
  expect(
    dimensions.documentWidth,
    "active room view should not scroll horizontally",
  ).toBeLessThanOrEqual(dimensions.viewportWidth + 1);
  expect(
    dimensions.documentHeight,
    "active room view should not scroll vertically",
  ).toBeLessThanOrEqual(dimensions.viewportHeight + 1);
}

async function assertBoardFits(page: Page, size = 16) {
  const topLeft = await page.getByTestId("board-cell-0-0").boundingBox();
  const bottomRight = await page
    .getByTestId(`board-cell-${size - 1}-${size - 1}`)
    .boundingBox();
  expect(topLeft).not.toBeNull();
  expect(bottomRight).not.toBeNull();
  const viewport = page.viewportSize()!;
  expect(topLeft!.x).toBeGreaterThanOrEqual(0);
  expect(topLeft!.y).toBeGreaterThanOrEqual(0);
  expect(bottomRight!.x + bottomRight!.width).toBeLessThanOrEqual(
    viewport.width + 1,
  );
  expect(bottomRight!.y + bottomRight!.height).toBeLessThanOrEqual(
    viewport.height + 1,
  );
  const dock = await page.getByTestId("room-bottom-dock").boundingBox();
  expect(dock).not.toBeNull();
  expect(bottomRight!.y + bottomRight!.height).toBeLessThanOrEqual(dock!.y + 1);
  await expect(page.locator(".zoom-control")).toHaveCount(0);
  const scroll = await page.locator(".board-scroll").evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth + 1);
  expect(scroll.scrollHeight).toBeLessThanOrEqual(scroll.clientHeight + 1);
  for (const selector of [
    '[data-testid="phase-controls"]',
    ".phase-controls-panel",
    ".shape-editor",
  ]) {
    const controls = page.locator(selector);
    if (await controls.count()) {
      const panelScroll = await controls.evaluate((element) => ({
        client: element.clientHeight,
        scroll: element.scrollHeight,
      }));
      expect(
        panelScroll.scroll,
        `${selector} must fit without an internal scroll area`,
      ).toBeLessThanOrEqual(panelScroll.client + 1);
    }
  }
  await assertNoDocumentOverflow(page);
}

async function assertRoomControlsAreTouchSized(page: Page) {
  const short = await page
    .locator('button:not(.board-cell), input:not([type="hidden"]), select')
    .evaluateAll((elements) =>
      elements
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            rect.width > 0 &&
            rect.height > 0 &&
            rect.height < 43.9
          );
        })
        .map((element) => ({
          label:
            element.getAttribute("aria-label") ?? element.textContent?.trim(),
          height: element.getBoundingClientRect().height,
        })),
    );
  expect(
    short,
    `room controls under 44px high: ${JSON.stringify(short)}`,
  ).toEqual([]);
}

async function waitForResponsiveLayout(page: Page) {
  let previous = "";
  let stableSamples = 0;
  await expect
    .poll(
      async () => {
        const current = await page.evaluate(() => {
          const rect = (selector: string) => {
            const element = document.querySelector(selector);
            if (!element) return null;
            const bounds = element.getBoundingClientRect();
            return [bounds.x, bounds.y, bounds.width, bounds.height].map(
              (value) => Math.round(value * 4) / 4,
            );
          };
          return JSON.stringify({
            viewport: [window.innerWidth, window.innerHeight],
            board: [
              rect('[data-testid="board-cell-0-0"]'),
              rect('[data-testid="board-cell-15-15"]'),
            ],
            dock: rect('[data-testid="room-bottom-dock"]'),
          });
        });
        if (current === previous) stableSamples += 1;
        else {
          previous = current;
          stableSamples = 0;
        }
        return stableSamples;
      },
      { timeout: 2_000, intervals: [25, 50, 100] },
    )
    .toBeGreaterThanOrEqual(2);
}

async function assertPhoneSizesFit(page: Page, actions: string[] = []) {
  const phaseByAction: Record<string, string> = {
    "submit-arena": "editor",
    "commit-turn": "game",
    "open-token-picker": "proof",
    "commit-recovery": "recovery",
  };
  const phase = phaseByAction[actions[0] ?? ""] ?? actions[0] ?? "board";
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await expect
      .poll(() => page.evaluate(() => window.innerWidth))
      .toBe(viewport.width);
    await waitForResponsiveLayout(page);
    await assertBoardFits(page);
    for (const action of actions)
      await expect(
        action === "forfeit" ? forfeitButton(page) : page.getByTestId(action),
      ).toBeInViewport({ ratio: 1 });
    await assertRoomControlsAreTouchSized(page);
    await page.screenshot({
      path: test
        .info()
        .outputPath(`mobile-${phase}-${viewport.width}x${viewport.height}.png`),
    });
  }
}

async function assertTouchTargets(page: Page) {
  const shortTargets = await page
    .locator(
      'button, input:not([type="hidden"]), select, .legal-links a, .legal-back',
    )
    .evaluateAll((elements) =>
      elements
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            rect.width > 0 &&
            rect.height > 0 &&
            rect.height < 43.9
          );
        })
        .map((element) => ({
          text: element.textContent?.trim(),
          tag: element.tagName,
          height: element.getBoundingClientRect().height,
        })),
    );
  expect(
    shortTargets,
    `interactive targets under 44px high: ${JSON.stringify(shortTargets)}`,
  ).toEqual([]);
}

test("desktop menu uses one tabbed card with rules beside it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await expect(page).toHaveTitle("The Color Game ByAidan");
  const card = page.locator(".menu-card");
  await expect(card).toHaveCount(1);
  const [form, rules] = await Promise.all([
    card.boundingBox(),
    page.getByRole("region", { name: "Game rules" }).boundingBox(),
  ]);
  expect(rules!.x).toBeGreaterThan(form!.x + form!.width);
  await page.getByTestId("create-name").fill("Ada");
  await page.getByTestId("join-tab").click();
  await expect(page.getByTestId("join-name")).toHaveValue("Ada");
  await expect(page.getByTestId("join-code")).toBeVisible();
  const joined = await card.boundingBox();
  expect(joined!.x).toBe(form!.x);
  expect(joined!.y).toBe(form!.y);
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
  await page.screenshot({
    path: test.info().outputPath("desktop-menu.png"),
    fullPage: true,
  });
});

test("mobile lobby and legal pages fit the viewport and keep controls usable", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  try {
    await page.goto("/");
    await expect(page).toHaveTitle("The Color Game ByAidan");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "The Color Game ByAidan",
    );
    expect(
      await page
        .locator("body")
        .evaluate((element) => getComputedStyle(element).overflowY),
    ).not.toBe("hidden");
    const card = page.locator(".menu-card");
    await expect(card).toHaveCount(1);
    const [form, rules] = await Promise.all([
      card.boundingBox(),
      page.getByRole("region", { name: "Game rules" }).boundingBox(),
    ]);
    expect(rules!.y).toBeGreaterThanOrEqual(form!.y + form!.height);
    await assertNoHorizontalOverflow(page);
    await assertTouchTargets(page);
    await page.screenshot({
      path: test.info().outputPath("mobile-menu-390.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 320, height: 780 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.clientWidth))
      .toBe(320);
    await assertNoHorizontalOverflow(page);
    await assertTouchTargets(page);

    for (const [path, heading] of [
      ["/privacy", "Privacy policy"],
      ["/terms", "Terms of use"],
    ] as const) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      const title = page.getByRole("heading", {
        level: 1,
        name: heading,
        exact: true,
      });
      await expect(title).toBeVisible();
      const titleFontSize = await title.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).fontSize),
      );
      expect(titleFontSize).toBeGreaterThanOrEqual(20);
      await expect(
        page.locator('a[href="mailto:aidanboissonneault@gmail.com"]').first(),
      ).toBeVisible();
      await expect(page.locator("body")).not.toContainText(
        /lorem ipsum|example\.com|TODO|your email/i,
      );
      expect(
        await page
          .locator("body")
          .evaluate((element) => getComputedStyle(element).overflowY),
      ).not.toBe("hidden");
      await assertNoHorizontalOverflow(page);
      await assertTouchTargets(page);
      await page.screenshot({
        path: test.info().outputPath(`legal-${path.slice(1)}.png`),
        fullPage: true,
        animations: "disabled",
      });
    }
  } finally {
    await context.close();
  }
});

test("mobile editor, game, proof, and recovery keep a full 16 by 16 board in one viewport", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser, true, true);
  const third = await joinedPlayer(
    browser,
    (await session(host)).code,
    "Grace",
    true,
  );
  try {
    for (const page of [host, guest, third.page])
      await page.setViewportSize({ width: 320, height: 568 });
    await third.page.getByTestId("ready-toggle").click();
    await expect(host.getByTestId("forfeit")).toHaveCount(0);
    await start(host, guest);
    await host.getByLabel("Game options").click();
    await expect(host.getByTestId("forfeit")).toBeVisible();
    await host.getByLabel("Game options").click();
    await expect(host.locator(".site-header .wordmark small")).toBeHidden();
    await expect(host.getByTestId("arena-size")).toHaveValue("16");
    await assertPhoneSizesFit(host, ["submit-arena", "undo-shape-stroke"]);
    await host.getByTestId("submit-arena").click();
    await guest.getByTestId("skip-arena").click();
    await expect
      .poll(async () => Object.keys((await snapshot(guest)).submissions).length)
      .toBe(2);
    const hostId = (await session(host)).playerId;
    const selected = await command(third.page, {
      type: "submit_arena",
      arena: null,
    });
    const chooser =
      selected.chooserId === (await session(guest)).playerId
        ? guest
        : third.page;
    await chooser.getByTestId(`choose-first-${hostId}`).click();

    await expect(host.getByTestId("room-topbar")).toBeVisible();
    await expect(host.getByTestId("countdown")).toBeVisible();
    await expect(host.getByTestId("room-bottom-dock")).toBeVisible();
    await expect(host.locator(".site-header")).toBeHidden();
    const hud = await host.getByTestId("room-topbar").boundingBox();
    expect(hud).not.toBeNull();
    expect(hud!.x).toBeLessThanOrEqual(16);
    expect(hud!.y).toBeLessThan(80);
    await assertPhoneSizesFit(host, [
      "commit-turn",
      "open-token-picker",
      "challenge",
    ]);
    await expect(host.getByTestId("commit-turn")).toHaveText("Play");

    await host.getByTestId("open-token-picker").click();
    const dialog = host.getByTestId("token-picker-dialog");
    await expect(dialog).toBeVisible();
    expect(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBeTruthy();
    expect(
      await host
        .locator("body")
        .evaluate((element) => getComputedStyle(element).overflowY),
    ).toBe("hidden");
    await assertRoomControlsAreTouchSized(host);
    await host.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(host.getByTestId("open-token-picker")).toBeFocused();
    await host.getByTestId("open-token-picker").click();
    await expect(dialog).toBeVisible();
    await host
      .getByTestId("token-picker-backdrop")
      .click({ position: { x: 4, y: 4 }, force: true });
    await expect(dialog).toBeHidden();
    expect(
      await host
        .locator("body")
        .evaluate((element) => getComputedStyle(element).overflowY),
    ).not.toBe("hidden");

    await chooseColor(host, "A");
    await expect(host.getByTestId("commit-turn")).toHaveCSS(
      "background-color",
      `rgb(${[1, 3, 5].map((i) => parseInt(colorHex("A").slice(i, i + 2), 16)).join(", ")})`,
    );
    await chooseColor(host, "B");
    await expect(host.getByTestId("commit-turn")).toHaveCSS(
      "background-color",
      `rgb(${[1, 3, 5].map((i) => parseInt(colorHex("B").slice(i, i + 2), 16)).join(", ")})`,
    );
    await chooseColor(host, "A");
    await expect(host.getByLabel("Game options")).toBeVisible();
    const widths = await Promise.all(
      ["clear-draft", "commit-turn", "challenge"].map(
        async (id) => (await host.getByTestId(id).boundingBox())!.width,
      ),
    );
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(6);
    await host.getByTestId("board-cell-0-0").click();
    await host.getByTestId("commit-turn").click();
    await chooseColor(guest, "A");
    await guest.getByTestId("board-cell-15-0").click();
    await chooseColor(guest, "B");
    await guest.getByTestId("board-cell-0-1").click();
    await guest.getByTestId("commit-turn").click();
    await turnTool(third.page, "challenge");
    await expect(guest.getByTestId("submit-proof")).toBeVisible();
    await assertPhoneSizesFit(guest, ["open-token-picker", "submit-proof"]);
    await expect(guest.getByTestId("submit-proof")).toHaveText("Confirm");
    await forfeitAndConfirm(guest);
    await expect(host.getByTestId("commit-recovery")).toBeVisible();
    await assertPhoneSizesFit(host, ["commit-recovery"]);
    await expect(host.getByTestId("commit-recovery")).toHaveText("Confirm");
    await host.setViewportSize({ width: 320, height: 568 });
    await forfeitAndConfirm(host);
    await expect(third.page.getByTestId("winner")).toHaveText("Grace");
  } finally {
    await third.close();
    await close();
  }
});

test("menu cards retain their contents and footprint while switching", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.getByTestId("create-name").fill("Ada");
  const card = page.locator(".menu-card");
  const rules = page.getByRole("region", { name: "Game rules" });
  const initialCard = await card.boundingBox();
  const initialRulesY = await rules.evaluate(
    (element) => element.getBoundingClientRect().top + window.scrollY,
  );
  await page.getByTestId("join-tab").click();
  await expect(
    page.locator(".menu-slide-leave-active").getByTestId("create-name"),
  ).toHaveValue("Ada");
  const measurements = await page.evaluate(
    () =>
      new Promise<Array<{ height: number; rulesY: number }>>((resolve) => {
        const samples: Array<{ height: number; rulesY: number }> = [];
        const start = performance.now();
        function frame(now: number) {
          const card = document
            .querySelector(".menu-card")!
            .getBoundingClientRect();
          const rules = document
            .querySelector(".menu-rules")!
            .getBoundingClientRect();
          samples.push({
            height: card.height,
            rulesY: rules.top + window.scrollY,
          });
          if (now - start < 750) requestAnimationFrame(frame);
          else resolve(samples);
        }
        requestAnimationFrame(frame);
      }),
  );
  expect(
    measurements.every(
      (sample) =>
        Math.abs(sample.height - initialCard!.height) < 1 &&
        Math.abs(sample.rulesY - initialRulesY) < 1,
    ),
  ).toBe(true);
  await expect(page.getByTestId("join-name")).toHaveValue("Ada");
  await page.getByTestId("join-code").fill("ABC123");
  await page.getByTestId("watch-tab").click();
  await expect(page.getByTestId("join-code").last()).toHaveValue("ABC123");
  await page.getByTestId("join-tab").click();
  await expect(page.getByTestId("join-name")).toHaveValue("Ada");
  await expect(page.getByTestId("join-code").last()).toHaveValue("ABC123");
  await expect
    .poll(async () => (await card.boundingBox())?.height)
    .toBe(initialCard?.height);
  expect(
    await rules.evaluate(
      (element) => element.getBoundingClientRect().top + window.scrollY,
    ),
  ).toBe(initialRulesY);
});

test("reels start from the previous display and keep a shared code between join and watch", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("create-name").fill("Ada");
  await page.getByTestId("join-tab").click();
  const arriving = page.locator(".menu-slide-enter-active");
  await expect(
    arriving.locator(".slot-reel > .reel-letter:first-child"),
  ).toHaveCount(6);
  expect(
    await arriving
      .locator(".slot-reel > .reel-letter:first-child")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-letter")).join(""),
      ),
  ).toBe("COLOR!");
  await page.getByTestId("join-code").fill("ABC123");
  await page.getByTestId("watch-tab").click();
  await expect(page.getByTestId("join-code").last()).toHaveValue("ABC123");
  await expect(
    page.locator(".menu-slide-enter-active .slot-reel-still"),
  ).toHaveCount(6);
  await page.getByRole("tab", { name: "Create room" }).click();
  expect(
    await page
      .locator(".menu-slide-enter-active .slot-reel > .reel-letter:first-child")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-letter")).join(""),
      ),
  ).toBe("ABC123");
  await expect(page.getByTestId("create-name")).toHaveValue("Ada");
});

test("lobby keeps the leave action on your player card and explains the start requirement", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.getByTestId("create-name").fill("Ada");
  await page.getByTestId("create-room").click();
  await expect(page.getByTestId("start-game")).toHaveText("Need 2 players");
  await expect(page.getByTestId("start-game")).toBeDisabled();
  await expect(
    page.getByText("Invite at least one more player to begin."),
  ).toHaveCount(0);
  await expect(
    page
      .locator(".player-list li")
      .filter({ hasText: "Ada" })
      .getByTestId("leave-lobby"),
  ).toBeVisible();
  await expect(page.getByTestId("forfeit")).toHaveCount(0);
  await expect(page.getByText("1/8", { exact: true })).toBeVisible();
  await expect(page.getByText("Your room", { exact: true })).toHaveCount(0);
  expect(
    await page
      .getByTestId("leave-lobby")
      .evaluate(
        (element) => getComputedStyle(element, "::before").backgroundColor,
      ),
  ).toBe("rgb(232, 91, 83)");
  const leaveBounds = await page.getByTestId("leave-lobby").boundingBox();
  const readyBounds = await page
    .getByTestId("player-ready-toggle")
    .boundingBox();
  expect(leaveBounds!.width).toBeCloseTo(readyBounds!.width, 2);
  expect(leaveBounds!.height).toBeCloseTo(readyBounds!.height, 2);
  await page.getByTestId("player-ready-toggle").click();
  await expect(page.getByTestId("player-ready-toggle")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("ready-toggle")).toContainText("Ready");
  await page.getByTestId("player-ready-toggle").click();
  await expect(page.getByTestId("player-ready-toggle")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page
      .locator(".player-list li")
      .filter({ hasText: "Ada" })
      .getByTestId("leave-lobby"),
  ).toBeVisible();
  await assertNoHorizontalOverflow(page);
});

test("ambient background stays seeded across screens and respects reduced motion", async ({
  page,
}) => {
  await page.goto("/");
  const background = page.locator(".ambient-background");
  const seed = await background.getAttribute("style");
  await page.getByTestId("create-name").fill("Ada");
  await page.getByTestId("create-room").click();
  await expect(page.getByTestId("room-code")).toBeVisible();
  await expect(background).toHaveAttribute("style", seed!);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".ambient-wave").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  await page.reload();
  await expect(background).not.toHaveAttribute("style", seed!);
});

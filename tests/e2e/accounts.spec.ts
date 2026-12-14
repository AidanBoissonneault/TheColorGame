import { devices, start, snapshot, forfeitAndConfirm } from "./helpers";
import { test, expect } from "@playwright/test";

test("mobile account signup requires acceptance and a saved profile replaces guest inputs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const methods = { email: true, google: true };
  let signedIn = false;
  await page.route("**/api/profile", (route) =>
    route.fulfill({
      json: {
        methods,
        signedIn,
        player: signedIn ? { name: "Ada", username: "ada_1" } : null,
      },
    }),
  );
  await page.goto("/color");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Create an account").click();
  const signup = dialog.getByRole("button", { name: "Sign up" });
  await expect(signup).toBeDisabled();
  await expect(dialog.getByText("Continue with Apple")).toHaveCount(0);
  await expect(dialog.getByText("Continue with Google")).toBeDisabled();
  await dialog.getByRole("checkbox").check();
  await expect(signup).toBeEnabled();
  await expect(dialog.getByText("Continue with Google")).toBeEnabled();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  signedIn = true;
  await page.reload();
  await expect(page.getByText("@ada_1")).toBeVisible();
  await expect(page.getByTestId("create-name")).toHaveCount(0);
  await page.getByTestId("join-tab").click();
  await expect(page.getByTestId("join-code")).toBeVisible();
  await expect(page.getByTestId("join-name")).toHaveCount(0);
});

test("account stats follow the game context and home links go to the right sites", async ({ page }) => {
  await page.route("**/api/profile", route => route.fulfill({
    json: { signedIn: true, player: { name: "Ada", username: "ada_1" } },
  }));
  await page.route("**/api/profile/stats*", route => route.fulfill({
    json: [{ game: "color", played: 4, wins: 3 }],
  }));
  for (const path of ["/", "/color"]) {
    if (path === "/color") await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    await expect(page.getByRole("link", { name: "not games" })).toHaveAttribute("href", "https://byaidan.com");
    if (path === "/color") {
      const brand = page.getByRole("link", { name: "ByAidan" });
      await expect(brand).toHaveAttribute("href", "https://games.byaidan.com");
      await brand.click({ trial: true });
    }
    await page.getByRole("button", { name: "Ada" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("75%")).toBeVisible();
    await dialog.getByRole("button", { name: "Close" }).click();
    const stats = page.getByRole("link", { name: "Stats", exact: true });
    await stats.click();
    await expect(stats).toHaveAttribute("aria-current", "page");
    await expect(page).toHaveURL(/#stats$/);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Stats." })).toBeVisible();
    await expect(page.locator("main").getByText("75%")).toHaveCount(path === "/" ? 2 : 1);
    await expect(page.getByRole("heading", { name: /All games/ })).toHaveCount(path === "/" ? 1 : 0);
    await page.goBack();
    await page.getByRole("button", { name: "Ada" }).click();
    await dialog.getByText("My stats").click();
    await expect(stats).toHaveAttribute("aria-current", "page");
    await expect(dialog).toHaveCount(0);
  }
});

test("mobile friend search and room discovery", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.route("**/api/profile", route => route.fulfill({
    json: { signedIn: true, player: { name: "Ada", username: "ada_1" } },
  }));
  let sent = false;
  await page.route("**/api/friends**", route => {
    if (route.request().url().endsWith("/rooms/color")) return route.fulfill({
      json: [{ username: "lin", code: "XYZ", status: "Playing" }],
    });
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ username: "ben", action: "request" });
      sent = true;
    }
    return route.fulfill({ json: sent || route.request().url().includes("?q=")
      ? [{ name: "Ben", username: "ben", status: sent ? "sent" : "none" }] : [] });
  });
  await page.goto("/color");
  await page.getByRole("button", { name: "Friends", exact: true }).click();
  await expect(page.getByText("No friends yet.", { exact: false })).toBeVisible();
  const popup = page.getByRole("dialog");
  const bounds = await popup.boundingBox();
  await page.getByRole("button", { name: "Add friend" }).click();
  expect(await popup.boundingBox()).toEqual(bounds);
  await page.getByPlaceholder("Username").fill("ben");
  await expect(page.getByText("Search results")).toBeVisible();
  await page.getByText("Send request", { exact: true }).click();
  await page.getByRole("button", { name: "Sent (1)" }).click();
  await expect(page.getByText("Sent requests")).toBeVisible();
  expect(await popup.boundingBox()).toEqual(bounds);
  await expect(page.getByText("Cancel", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByTestId("join-tab").click();
  await expect(page.getByRole("button", { name: /@lin.*Watch/ })).toBeVisible();
});

test("midgame join watches until a rematch opens", async ({ browser, page }) => {
  const { host, guest, close } = await devices(browser);
  try {
    await start(host, guest);
    const { code } = await snapshot(host);
    await page.goto("/color?room=" + code);
    await page.getByTestId("join-name").fill("Sam");
    await page.getByTestId("join-room").click();
    await expect(page.getByTestId("viewer-screen")).toBeVisible();
    await expect(page.getByTestId("viewer-join")).toHaveCount(0);
    await forfeitAndConfirm(guest);
    await host.getByTestId("play-again").click();
    await page.getByTestId("viewer-join").click();
    await expect(page.getByTestId("ready-toggle")).toBeVisible();
    expect((await snapshot(host)).players).toHaveLength(3);
  } finally {
    await close();
  }
});

test("hub navigation and token picker fit a narrow phone", async ({ page }) => {
  let icon = "A";
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route("**/api/profile", route => route.fulfill({
    json: { signedIn: true, player: { name: "Ada", username: "ada_1", icon } },
  }));
  await page.route("**/api/profile/icon", route => {
    icon = route.request().postDataJSON().icon;
    return route.fulfill({ json: { icon } });
  });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("button", { name: "Ada" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /^Token / })).toHaveCount(16);
  const pick = dialog.getByRole("button", { name: "Token D" });
  await pick.click();
  await expect(pick).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(nav.locator(".player-token")).toHaveCSS("background-color", "rgb(162, 118, 255)");
  expect(await nav.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await nav.getByText("Watch").click();
  await expect(page.getByTestId("watch-code")).toBeVisible();
  await expect(page.locator(".shelf")).toHaveCount(0);
  await nav.getByText("Games").click();
  await expect(page.locator(".shelf")).toBeVisible();
});

test("footer fills short pages and follows long content", async ({ page }) => {
  for (const path of ["/", "/color"]) {
    await page.setViewportSize({ width: 1280, height: 1200 });
    await page.goto(path);
    const footer = page.getByRole("contentinfo");
    await expect(footer).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await footer.evaluate(el => el.getBoundingClientRect().bottom)).toBeCloseTo(1200, 0);
    await page.setViewportSize({ width: 360, height: 480 });
    await expect.poll(() => footer.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThan(480);
    await footer.scrollIntoViewIfNeeded();
    await expect(footer).toBeInViewport();
  }
});

test("shared navigation and mobile backdrop cover the viewport through the footer", async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  try {
    for (const path of ["/", "/color"]) {
      await page.goto(path);
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      await expect(nav.getByTestId("watch-tab")).toHaveCount(path === "/" ? 1 : 0);
      await expect(nav.getByTestId("patch-tab")).toBeVisible();
      await expect(page.locator(".menu-tabs")).toHaveCount(path === "/" ? 0 : 1);
      await expect(page.locator(".menu-tabs #patch-tab")).toHaveCount(0);
      await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
      const background = page.locator(".ambient-background");
      for (const bottom of [false, true]) {
        if (bottom) await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
        expect(await background.evaluate(el => {
          const rect = el.getBoundingClientRect();
          return rect.top < 0 && rect.bottom > innerHeight && document.body.scrollWidth <= innerWidth;
        })).toBe(true);
      }
    }
  } finally {
    await page.close();
  }
});

test("hub friends page shows activity, joins and profile actions", async ({ page }) => {
  await page.route("**/api/profile", route => route.fulfill({
    json: { signedIn: true, player: { name: "Ada", username: "ada_1" } },
  }));
  let removed = false;
  await page.route("**/api/friends", route => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ username: "ben", action: "remove" });
      removed = true;
    }
    return route.fulfill({ json: removed ? [] : [
      { name: "Ben", username: "ben", status: "friends", online: true, code: "XYZ",
        game: "color", phase: "playing", stats: [{ game: "color", played: 4, wins: 3 }] },
      { name: "Lin", username: "lin", status: "friends", online: false, lastSeen: Date.now() - 7200000 },
    ] });
  });
  await page.goto("/");
  await page.getByRole("link", { name: "Friends", exact: true }).click();
  await expect(page).toHaveURL(/#friends$/);
  await expect(page.getByText("2h ago", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Join" })).toHaveAttribute("href", "/color?watch=XYZ");
  await expect(page.getByText("Remove friend")).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole("button", { name: /@ben/ }).click();
  await expect(page.getByText("75%")).toBeVisible();
  await page.getByRole("button", { name: "Back to friends" }).click();
  await page.getByRole("button", { name: /@ben/ }).click();
  await page.getByRole("button", { name: "Remove friend" }).click();
  await expect(page.getByText("No friends yet.", { exact: false })).toBeVisible();
});

test("patch notes have dedicated hub and game screens", async ({ page }) => {
  for (const path of ["/", "/color"]) {
    await page.goto(path);
    if (path === "/color") await page.getByRole("tab", { name: "Local" }).click();
    const notes = page.getByRole("link", { name: "Patch notes" });
    await notes.click();
    await expect(notes).toHaveAttribute("aria-current", "page");
    await expect(page.locator("main h1:visible")).toHaveText("Patch notes.");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(page.locator(".notes article").first()).toBeVisible();
    await page.goBack();
    await expect(page.locator(".notes")).toHaveCount(0);
    if (path === "/color")
      await expect(page.getByRole("tab", { name: "Local" })).toHaveAttribute("aria-selected", "true");
    await page.goto(path + "#patch-notes");
    await page.reload();
    await expect(notes).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: path === "/" ? "Games" : "Back to The Color Game", exact: true }).click();
    await expect(page.locator(".notes")).toHaveCount(0);
  }
});

test("mobile patch notes return to the same lobby after refresh", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/color");
  await page.getByTestId("create-name").fill("Ada");
  await page.getByTestId("create-room").click();
  const room = page.getByTestId("room-code");
  await expect(room).toBeVisible();
  const code = (await room.textContent())!;
  await page.getByRole("link", { name: "Patch notes" }).click();
  await expect(room).toBeHidden();
  await page.reload();
  await page.getByRole("link", { name: "Back to lobby" }).click();
  await expect(room).toBeVisible();
  await expect(room).toHaveText(code);
});

test("signup invites open registration and find the inviter once signed in", async ({ page }) => {
  let signedIn = false;
  await page.route("**/api/profile", route => route.fulfill({
    json: { methods: { email: true }, signedIn, player: signedIn ? { name: "Ben", username: "ben" } : null },
  }));
  await page.route("**/api/friends**", route => route.fulfill({
    json: route.request().url().endsWith("?q=ada_1") ? [{ name: "Ada", username: "ada_1", status: "none" }] : [],
  }));
  await page.goto("/?signup=ada_1#friends");
  await expect(page.getByRole("heading", { name: "Sign up" })).toBeVisible();
  signedIn = true;
  await page.reload();
  await expect(page.getByPlaceholder("Username")).toHaveValue("ada_1");
  await expect(page.getByText("Send request")).toBeVisible();
  await page.getByPlaceholder("Username").fill("ad");
  await expect(page.getByText("Send request")).toHaveCount(0);
});

test("incoming invites link to the lobby and can be dismissed", async ({ page }) => {
  await page.route("**/api/profile", route => route.fulfill({
    json: { signedIn: true, player: { name: "Ben", username: "ben" } },
  }));
  await page.route("**/api/friends/invites", route => route.fulfill({
    json: [{ username: "ada_1", game: "color", code: "ABC", sent: Date.now() }],
  }));
  await page.goto("/");
  const join = page.getByRole("link", { name: "Join ABC" });
  await expect(join).toHaveAttribute("href", "/color?room=ABC");
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(join).toHaveCount(0);
});

test("lobby invites send the active code to a selected friend", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.route("**/api/profile", route => route.fulfill({
    json: { signedIn: true, player: { name: "Ada", username: "ada_1" } },
  }));
  await page.route("**/api/friends", route => route.fulfill({
    json: [{ username: "ben", name: "Ben", status: "friends" }],
  }));
  let sent;
  await page.route("**/api/friends/invites", route => {
    if (route.request().method() === "POST") sent = route.request().postDataJSON();
    return route.fulfill({ json: [] });
  });
  await page.goto("/color");
  await expect(page.getByText("@ada_1")).toBeVisible();
  await page.getByTestId("create-room").click();
  const code = await page.getByTestId("room-code").textContent();
  await page.getByRole("button", { name: "Invite friends" }).click();
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByRole("button", { name: "Invited", exact: true })).toBeDisabled();
  expect(sent).toEqual({ username: "ben", code });
});

test("mobile Stats returns signed-out players to the same lobby", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/color");
  await page.getByTestId("create-name").fill("Ada");
  await page.getByTestId("create-room").click();
  const room = page.getByTestId("room-code");
  const code = (await room.textContent())!;
  await page.getByRole("link", { name: "Stats", exact: true }).click();
  await expect(page.getByText("Sign in to see your stats.")).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: "Back to lobby" }).click();
  await expect(room).toHaveText(code);
  await expect(room).toBeVisible();
});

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
    await page.getByRole("button", { name: "Account" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("My stats").click();
    await expect(dialog.getByText("75%")).toHaveCount(path === "/" ? 2 : 1);
    await expect(dialog.getByText("All games")).toHaveCount(path === "/" ? 1 : 0);
    await dialog.getByText("Back to account").click();
    await expect(dialog.getByText("Sign out")).toBeVisible();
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
    return route.fulfill({ json: route.request().url().includes("?q=")
      ? [{ name: "Ben", username: "ben", status: sent ? "sent" : "none" }] : [] });
  });
  await page.goto("/color");
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("button", { name: "Friends", exact: true }).click();
  await page.getByPlaceholder("Username").fill("ben");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByText("Add friend", { exact: true }).click();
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

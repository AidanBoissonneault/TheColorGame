import { expect, test } from "@playwright/test";

test("directory shows the real board, shared brand and upcoming game", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".ambient-background")).toBeVisible();
  await expect(page.locator(".brand img")).toHaveAttribute("src", "/byaidan.svg");
  await expect(page.locator(".corner-view .board-piece")).toHaveCount(7);
  await expect(page.getByRole("heading", { name: "The Hidden Stock Game" })).toBeVisible();
  await expect(page.getByText(/Trade mystery stocks/)).toBeVisible();
  await expect(page.getByText("Coming soon")).toBeVisible();
  await expect(page.locator(".stock .art")).toHaveCSS("background-color", "rgb(44, 44, 44)");
  await expect(page.getByRole("link", { name: /Stock Game/ })).toHaveCount(0);
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(450);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: test.info().outputPath("directory-" + width + ".png"), fullPage: true });
  }
  await page.getByRole("link", { name: /The Color Game/ }).click();
  await expect(page.getByTestId("create-name")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("color-link.corner-view"))).toBeNull();
});

test("old invite links open the Color Game and do not replace another saved seat", async ({ page }) => {
  await page.goto("/color");
  await page.getByTestId("create-name").fill("Host");
  await page.getByTestId("create-room").click();
  const code = (await page.getByTestId("room-code").textContent())!;
  const response = await page.request.post("/api/rooms", { data: { name: "Other host" } });
  expect(response.status()).toBe(201);
  const other = await response.json();
  await page.goto("/?room=" + other.room.code);
  await expect(page.getByTestId("join-code")).toHaveValue(other.room.code);
  await page.goto("/r/" + code);
  await expect(page.getByTestId("room-code")).toHaveText(code);
});

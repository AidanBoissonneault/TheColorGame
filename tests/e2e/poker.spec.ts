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
  await other.close();
});

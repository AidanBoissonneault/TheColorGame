import { test, expect } from "@playwright/test";
import { devices } from "./helpers";
test("online host changes the clock for everyone", async ({ browser }) => {
  const { host, guest, close } = await devices(browser);
  try {
    await host.getByRole("button",{name:"Clock",exact:true}).click();
    await host.getByTestId("clock-blitzPlus").click();
    await expect(guest.getByTestId("room-timer-settings")).toContainText(
      "5 min per player + 3 sec",
    );
    await expect(guest.getByTestId("clock-rapid")).toHaveCount(0);
    await host.getByTestId("start-game").click();
    await guest.getByLabel("Game options").click();
    await expect(guest.getByTestId("game-room-settings")).toContainText(
      "Blitz",
    );
  } finally {
    await close();
  }
});
for (const width of [320, 1280]) {
  test("solo bullet clock at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/color");
    await page.locator("#local-tab").click();
    await page.getByText("Echo", { exact: true }).click();
    await page.getByTestId("clock-bullet").click();
    await page.getByText("Choose tiles", { exact: false }).click();
    await page.getByRole("button",{name:width === 320 ? "triangle" : "hexagon"}).click();
    await page.getByText("Skip", { exact: true }).click();
    await page.getByTestId("choose-first-human").click();
    await expect(page.getByTestId("countdown")).toHaveText(/^(1:00|0:5\d)$/);
  });
}

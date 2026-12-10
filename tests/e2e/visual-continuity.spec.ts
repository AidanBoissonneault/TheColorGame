import { test, expect } from "@playwright/test";
import {
  devices,
  forfeitAndConfirm,
  session,
  snapshot,
  start,
} from "./helpers";

test("screens retain their appearance while room phases change", async ({
  browser,
}, testInfo) => {
  const { host, guest, close } = await devices(browser);
  try {
    await expect(host.getByTestId("forfeit")).toHaveCount(0);
    const roster = await host
      .getByRole("region", { name: "Players" })
      .boundingBox();
    const rules = await host
      .getByRole("region", { name: "Game rules" })
      .boundingBox();
    const card = await host.locator(".lobby-screen .menu-card").boundingBox();
    expect(roster!.x).toBeGreaterThan(card!.x + card!.width);
    expect(rules!.y).toBeGreaterThanOrEqual(
      Math.max(roster!.y + roster!.height, card!.y + card!.height),
    );
    const tokens = host
      .getByRole("region", { name: "Players" })
      .locator(".player-token");
    await expect(tokens).toHaveCount(2);
    expect(await tokens.allTextContents()).toEqual(["", ""]);
    const colors = await tokens.evaluateAll((nodes) =>
      nodes.map((node) => getComputedStyle(node).backgroundColor),
    );
    expect(new Set(colors).size).toBe(2);
    await host.screenshot({
      path: testInfo.outputPath("lobby.png"),
      animations: "disabled",
    });
    await host.evaluate(() => {
      const captured: string[] = [];
      (window as Window & { capturedScreens?: string[] }).capturedScreens =
        captured;
      new MutationObserver(() => {
        const leaving = document.querySelector(".screen-snapshot");
        if (leaving) captured.push(leaving.textContent ?? "");
      }).observe(document.querySelector("main")!, { childList: true });
    });
    await start(host, guest);
    await expect(host.getByTestId("forfeit")).toBeVisible();
    expect(
      await host.evaluate(() =>
        (
          window as Window & { capturedScreens?: string[] }
        ).capturedScreens?.some((text) => text.includes("Copy invite link")),
      ),
    ).toBe(true);
    await host.screenshot({
      path: testInfo.outputPath("editor.png"),
      animations: "disabled",
    });
    await host.getByTestId("skip-arena").click();
    await guest.getByTestId("skip-arena").click();
    const hostId = (await session(host)).playerId;
    await expect
      .poll(async () => (await snapshot(host)).phase)
      .toBe("order_choice");
    const chooser = (await snapshot(host)).chooserId === hostId ? host : guest;
    await expect(chooser.getByTestId(`choose-first-${hostId}`)).toBeVisible();
    await chooser.screenshot({
      path: testInfo.outputPath("order.png"),
      animations: "disabled",
    });
    await chooser.getByTestId(`choose-first-${hostId}`).click();
    await expect(host.getByTestId("commit-turn")).toBeVisible();
    await host.screenshot({
      path: testInfo.outputPath("playing.png"),
      animations: "disabled",
    });
    await forfeitAndConfirm(guest);
    await expect(host.getByTestId("winner")).toHaveText("Ada");
    await host.screenshot({
      path: testInfo.outputPath("results.png"),
      animations: "disabled",
    });
  } finally {
    await close();
  }
});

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

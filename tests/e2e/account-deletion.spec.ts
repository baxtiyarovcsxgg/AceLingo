import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  expireAccessToken,
  PASSWORD,
  signIn,
  signUpAndConfirm,
  uniqueEmail,
  waitForHydration,
} from "./helpers";

/**
 * Task 1.22: a user requests deletion with their password, every session ends, and on the
 * next sign-in the account shows only the grace-period screen until they keep it.
 */
test.use({ storageState: { cookies: [], origins: [] } });

test("deletion needs the password, locks the account, and can be cancelled", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail("delete");
  await signUpAndConfirm(page, email);
  // A second device signed in to the same account.
  const second = await browser.newContext({ storageState: await page.context().storageState() });
  const secondPage = await second.newPage();
  await secondPage.goto("/en/dashboard");
  await expect(secondPage.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

  await page.goto("/en/settings");
  await waitForHydration(page);
  const form = page.getByRole("region", { name: "Delete my account" });
  await form.getByRole("button", { name: "Delete my account" }).click();
  await expect(form.getByRole("alert")).toHaveText("Tick the box to confirm.");

  await form.getByRole("checkbox").check();
  await form.getByLabel("Your password").fill("not-the-password-1");
  await form.getByRole("button", { name: "Delete my account" }).click();
  await expect(form.getByText("The password is not correct.")).toBeVisible();

  await form.getByLabel("Your password").fill(PASSWORD);
  await form.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/en\/sign-in$/);

  // Every session ended, including the other device's: its refresh token no longer works.
  // (An access token already issued stays valid until it expires, at most an hour, and then
  // shows only the locked screen, because the database locks the account.)
  await expireAccessToken(second);
  await secondPage.goto("/en/dashboard");
  await expect(secondPage).toHaveURL(/\/en\/sign-in/);
  await second.close();

  await signIn(page, email);
  await expect(
    page.getByRole("heading", { level: 1, name: "Your account will be deleted" }),
  ).toBeVisible();
  await page.goto("/en/languages");
  await expect(
    page.getByRole("heading", { level: 1, name: "Your account will be deleted" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Export my data" })).toBeEnabled();

  await page.evaluate(() => document.fonts.ready);
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await waitForHydration(page).catch(() => undefined);
  await page.getByRole("button", { name: "Keep my account" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My languages" })).toBeVisible();
});

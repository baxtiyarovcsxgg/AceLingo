import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import {
  expireAccessToken,
  PASSWORD,
  recoveryLink,
  signIn,
  signUpAndConfirm,
  uniqueEmail,
  USER_STATE,
  waitForHydration,
} from "./helpers";

const NEW_PASSWORD = "another-staple-horse-7";

async function requestReset(page: Page, email: string) {
  await page.goto("/en/sign-in");
  await waitForHydration(page);
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page).toHaveURL(/\/en\/forgot-password$/);
  await waitForHydration(page);
  // Client navigation keeps the sign-in page hidden in the DOM; role queries skip it.
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
}

async function chooseNewPassword(page: Page, password: string, confirm = password) {
  await waitForHydration(page);
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Repeat the new password").fill(confirm);
  await page.getByRole("button", { name: "Save new password" }).click();
}

/**
 * Password reset against the local Supabase stack, reading reset emails from Mailpit. Every
 * test starts signed out unless it says otherwise.
 */
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("password reset", () => {
  test("works once, signs out everywhere and the link can't be reused", async ({
    page,
    browser,
  }) => {
    const email = uniqueEmail("reset");
    await signUpAndConfirm(page, email);

    // A second device stays signed in until the reset.
    const otherDevice = await browser.newContext({
      storageState: await page.context().storageState(),
    });
    const other = await otherDevice.newPage();
    await other.goto("/en/dashboard");
    await expect(other).toHaveURL(/\/en\/dashboard$/);

    await page.context().clearCookies();
    await requestReset(page, email);

    const link = await recoveryLink(email);
    await page.goto(link);
    await expect(page).toHaveURL(/\/en\/reset-password$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Choose a new password" }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);

    await chooseNewPassword(page, NEW_PASSWORD, "something-else-1");
    await expect(page.getByText("The passwords don't match.")).toBeVisible();

    await chooseNewPassword(page, PASSWORD);
    await expect(page.locator("[data-slot=alert]")).toContainText(
      "Choose a password different from your current one.",
    );

    await chooseNewPassword(page, NEW_PASSWORD);
    await expect(page).toHaveURL(/\/en\/password-updated$/);
    await expect(
      page.getByRole("heading", { name: "Your password has been changed" }),
    ).toBeVisible();

    // The recovery session ended with the reset.
    await page.goto("/en/reset-password");
    await expect(page).toHaveURL(/\/en\/reset-link-expired$/);
    await page.goto("/en/dashboard");
    await expect(page).toHaveURL(/\/en\/sign-in$/);

    // The same link does not work twice.
    await page.goto(link);
    await expect(page).toHaveURL(/\/en\/reset-link-expired$/);
    await expect(
      page.getByRole("heading", { name: "This reset link has expired or was already used" }),
    ).toBeVisible();

    // The other device's refresh token was revoked: once its access token expires, it is out.
    await expireAccessToken(otherDevice);
    await other.goto("/en/dashboard");
    await expect(other).toHaveURL(/\/en\/sign-in$/);
    await otherDevice.close();

    await signIn(page, email, PASSWORD);
    await expect(page.locator("[data-slot=alert]")).toContainText(
      "The email or password is incorrect.",
    );
    await signIn(page, email, NEW_PASSWORD);
    await expect(page).toHaveURL(/\/en\/dashboard$/);
  });

  test("answers the same for an address without an account", async ({ page }) => {
    await requestReset(page, uniqueEmail("nobody"));
    await expect(page.getByText(/If an account uses/)).toBeVisible();
  });

  test("rejects a tampered link", async ({ page }) => {
    await page.goto("/en/auth/recovery?token_hash=pkce_0000&type=recovery");
    await expect(page).toHaveURL(/\/en\/reset-link-expired$/);
    await page.goto("/en/auth/recovery?token_hash=abc&type=email");
    await expect(page).toHaveURL(/\/en\/reset-link-expired$/);
  });

  test("the new-password form needs a reset link when signed out", async ({ page }) => {
    await page.goto("/en/reset-password");
    await expect(page).toHaveURL(/\/en\/reset-link-expired$/);
  });

  test("a password sign-in can't set a password without the old one", async ({ page }) => {
    const email = uniqueEmail("nopw");
    await signUpAndConfirm(page, email);
    await page.context().clearCookies();
    await signIn(page, email);
    await expect(page).toHaveURL(/\/en\/dashboard$/);
    await page.goto("/en/reset-password");
    await expect(page).toHaveURL(/\/en\/reset-link-expired$/);
  });

  test.describe("signed in normally", () => {
    test.use({ storageState: USER_STATE });

    test("is sent to the dashboard from the forgot-password page", async ({ page }) => {
      await page.goto("/en/forgot-password");
      await expect(page).toHaveURL(/\/en\/dashboard$/);
    });
  });
});

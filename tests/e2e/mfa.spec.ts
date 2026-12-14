import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import {
  PASSWORD,
  recoveryLink,
  signIn,
  signUpAndConfirm,
  totpCode,
  uniqueEmail,
  waitForHydration,
} from "./helpers";

/**
 * Optional TOTP MFA (task 1.15) against the local stack. Codes come from the secret the setup
 * screen shows, computed like an authenticator app would.
 */
test.use({ storageState: { cookies: [], origins: [] } });

async function addAuthenticator(page: Page, button: string) {
  await page.goto("/en/security");
  await waitForHydration(page).catch(() => undefined);
  await page.getByRole("button", { name: button }).click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  await page.getByLabel("Verification code").fill(totpCode(secret));
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByTestId("mfa-status")).toHaveText("On");
  return secret;
}

async function enterCode(page: Page, code: string, factor?: string) {
  await waitForHydration(page);
  if (factor) await page.getByLabel("Authenticator").selectOption({ label: factor });
  await page.getByLabel("Verification code").fill(code);
  await page.getByRole("button", { name: "Verify" }).click();
}

async function signOutViaHeader(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).first().click();
  await expect(page).toHaveURL(/\/en$/);
}

test("an authenticator guards sign-in, a backup works, and removing both turns MFA off", async ({
  page,
}) => {
  const email = uniqueEmail("mfa");
  await signUpAndConfirm(page, email);
  await page.goto("/en/security");
  await expect(page.getByTestId("mfa-status")).toHaveText("Off");

  const main = await addAuthenticator(page, "Set up an authenticator app");
  await expect(page.getByText("Authenticator app 1")).toBeVisible();
  const backup = await addAuthenticator(page, "Add a backup authenticator");
  await expect(page.getByText("Authenticator app 2")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a backup authenticator" })).toHaveCount(0);

  await signOutViaHeader(page);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/en\/mfa$/);
  await expect(page.getByRole("heading", { name: "Enter your verification code" })).toBeVisible();

  // Without the code, app pages send the session back to the challenge.
  await page.goto("/en/dashboard");
  await expect(page).toHaveURL(/\/en\/mfa$/);

  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  expect(main).not.toBe(backup);
  await enterCode(page, "000000");
  await expect(page.locator("[data-slot=alert]")).toContainText(
    "That code is wrong or has expired",
  );

  await enterCode(page, totpCode(backup, 1), "Authenticator app 2");
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

  // Remove both; the last one warns that MFA turns off.
  await page.goto("/en/security");
  await waitForHydration(page).catch(() => undefined);
  await page.getByRole("button", { name: "Remove Authenticator app 2" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  // This session was unlocked with app 2, so the remaining app confirms before going on.
  await expect(page).toHaveURL(/\/en\/mfa\?next=security$/);
  await enterCode(page, totpCode(main, 1));
  await expect(page).toHaveURL(/\/en\/security$/);
  await expect(page.getByText("Authenticator app 2")).toHaveCount(0);
  await waitForHydration(page).catch(() => undefined);
  await page.getByRole("button", { name: "Remove Authenticator app 1" }).click();
  await expect(page.getByText("This is your only authenticator.")).toBeVisible();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByTestId("mfa-status")).toHaveText("Off");

  await signOutViaHeader(page);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/en\/dashboard$/);
});

test("a reset link for an account with MFA asks for the code first", async ({ page }) => {
  const email = uniqueEmail("mfa-reset");
  await signUpAndConfirm(page, email);
  const secret = await addAuthenticator(page, "Set up an authenticator app");
  await page.context().clearCookies();

  await page.goto("/en/forgot-password");
  await waitForHydration(page);
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  await page.goto(await recoveryLink(email));
  await expect(page).toHaveURL(/\/en\/mfa\?next=reset$/);
  await enterCode(page, totpCode(secret, 1));
  await expect(page).toHaveURL(/\/en\/reset-password$/);

  await waitForHydration(page);
  await page.getByLabel("New password", { exact: true }).fill(`${PASSWORD}-new`);
  await page.getByLabel("Repeat the new password").fill(`${PASSWORD}-new`);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/en\/password-updated$/);
});

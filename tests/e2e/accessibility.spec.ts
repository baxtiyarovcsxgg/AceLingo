import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import {
  createPendingAccount,
  PASSWORD,
  signIn,
  signUpAndConfirm,
  signUpToOnboarding,
  uniqueEmail,
  USER_STATE,
  waitForHydration,
} from "./helpers";

const PAGES = [
  "/en/dev/tokens",
  "/en/dev/typography",
  "/en/dev/ui",
  "/ar/dev/ui",
  "/en",
  "/ar",
  "/ja",
  "/en/sign-in",
  "/en/sign-up",
  "/ar/sign-up",
  "/en/link-expired",
  "/en/forgot-password",
  "/ar/forgot-password",
  "/en/reset-link-expired",
  "/en/password-updated",
  "/en/sign-in-failed",
];
/** Pages that need a signed-in user. */
const APP_PAGES = [
  "/en/dashboard",
  "/ar/dashboard",
  "/en/languages",
  "/ar/languages",
  "/en/settings",
  "/ar/settings",
  "/en/security",
  "/ar/security",
];
const SCHEMES = ["light", "dark"] as const;

async function expectNoViolations(page: Page, path: string, colorScheme: (typeof SCHEMES)[number]) {
  await page.emulateMedia({ colorScheme });
  await page.goto(path);
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${colorScheme}\\b`));
  await page.evaluate(() => document.fonts.ready);

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  expect(
    results.violations.map((v) => ({
      id: v.id,
      help: v.help,
      targets: v.nodes.map((n) => n.target.join(" ")),
    })),
  ).toEqual([]);
}

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const path of PAGES) {
    for (const colorScheme of SCHEMES) {
      test(`${path} has no WCAG 2.2 AA violations in ${colorScheme} mode`, async ({ page }) => {
        await expectNoViolations(page, path, colorScheme);
      });
    }
  }
});

test.describe("signed in", () => {
  test.use({ storageState: USER_STATE });
  for (const path of APP_PAGES) {
    for (const colorScheme of SCHEMES) {
      test(`${path} has no WCAG 2.2 AA violations in ${colorScheme} mode`, async ({ page }) => {
        await expectNoViolations(page, path, colorScheme);
      });
    }
  }
});

test.describe("eligibility step", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const colorScheme of SCHEMES) {
    test(`has no WCAG 2.2 AA violations in ${colorScheme} mode`, async ({ page }) => {
      const email = uniqueEmail(`a11y-step-${colorScheme}`);
      await createPendingAccount(email);
      await signIn(page, email);
      await expect(page.getByRole("heading", { level: 1, name: "One more step" })).toBeVisible();
      await expectNoViolations(page, "/en/dashboard", colorScheme);
    });
  }
});

test.describe("onboarding steps", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const colorScheme of SCHEMES) {
    test(`have no WCAG 2.2 AA violations in ${colorScheme} mode`, async ({ page }) => {
      await signUpToOnboarding(page, uniqueEmail(`a11y-onb-${colorScheme}`));
      await expectNoViolations(page, "/en/onboarding", colorScheme);
      await waitForHydration(page);
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(
        page.getByRole("heading", { name: "What brings you to AceLingo?" }),
      ).toBeVisible();
      await expectNoViolations(page, "/en/onboarding", colorScheme);
      await waitForHydration(page);
      await page.getByRole("radio", { name: /I run a school or a team/ }).check();
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByRole("heading", { name: "About you" })).toBeVisible();
      await expectNoViolations(page, "/en/onboarding", colorScheme);
      await waitForHydration(page);
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByRole("heading", { name: "Your organization" })).toBeVisible();
      await expectNoViolations(page, "/en/onboarding", colorScheme);
    });
  }
});

test("keyboard focus is visible on interactive elements", async ({ page }) => {
  await page.goto("/en/dev/ui");
  const button = page.getByRole("button", { name: "Primary", exact: true });
  await button.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  const boxShadow = await button.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(boxShadow).not.toBe("none");
});

test.describe("keyboard only", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("signing in needs no mouse", async ({ page }) => {
    const email = uniqueEmail("a11y-keys");
    await signUpAndConfirm(page, email);
    await page.context().clearCookies();

    await page.goto("/en/sign-in");
    await waitForHydration(page);
    const emailField = page.getByRole("textbox", { name: "Email" });
    // Tab from the top of the page until the email field has focus, as a keyboard user would.
    for (
      let i = 0;
      i < 30 && !(await emailField.evaluate((el) => el === document.activeElement));
      i++
    ) {
      await page.keyboard.press("Tab");
    }
    await expect(emailField).toBeFocused();
    await page.keyboard.type(email);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/en\/dashboard$/);
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  });
});

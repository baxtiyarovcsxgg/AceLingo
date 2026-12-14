import { expect, test } from "@playwright/test";

test("the root redirects to the default locale", async ({ page }) => {
  const response = await page.goto("/");
  expect(new URL(page.url()).pathname).toBe("/en");
  expect(response?.ok()).toBe(true);
});

test("paths without a locale get the locale prefix", async ({ page }) => {
  await page.goto("/dev/ui");
  expect(new URL(page.url()).pathname).toBe("/en/dev/ui");
});

test("an unsupported locale redirects to the same path in the default locale", async ({ page }) => {
  await page.goto("/xx/dev/ui");
  expect(new URL(page.url()).pathname).toBe("/en/dev/ui");
});

test("html carries lang and dir for the locale", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("text comes from the message catalog", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByText("The all-in-one language platform.")).toBeVisible();
  await expect(page).toHaveTitle("AceLingo");
});

test("an unknown page under a valid locale is a 404", async ({ page }) => {
  const response = await page.goto("/en/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
});

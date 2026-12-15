import { expect, type Page, test } from "@playwright/test";
import { signUpToOnboarding, uniqueEmail, waitForHydration } from "./helpers";

/**
 * Task 1.19: each onboarding path reaches its dashboard, and an interrupted onboarding resumes
 * at the same step in a new browser, because the step is stored in the database.
 */

async function chooseIntent(page: Page, name: RegExp) {
  await waitForHydration(page);
  await page.getByRole("radio", { name }).check();
  await page.getByRole("button", { name: "Continue" }).click();
}

test("learner: picks Russian, resumes after closing the browser, adds a language with a level", async ({
  page,
  browser,
}) => {
  await signUpToOnboarding(page, uniqueEmail("onb-learn"));
  await expect(page.getByText("Step 1 of 4")).toBeVisible();
  await waitForHydration(page);
  await page.getByRole("radio", { name: "Русский" }).check();
  await page.getByRole("button", { name: "Continue" }).click();

  // The rest of the flow follows the chosen language.
  await expect(page).toHaveURL(/\/ru\/onboarding$/);
  await expect(page.getByRole("heading", { name: "Что привело вас в AceLingo?" })).toBeVisible();
  await waitForHydration(page);
  await page.getByRole("radio", { name: /Хочу изучать язык/ }).check();
  await page.getByRole("button", { name: "Продолжить" }).click();
  await expect(page.getByRole("heading", { name: "О вас" })).toBeVisible();

  // A new browser with the same session continues at the profile step.
  const state = await page.context().storageState();
  await page.context().close();
  const context = await browser.newContext({ storageState: state });
  const resumed = await context.newPage();
  await resumed.goto("/ru/dashboard");
  await expect(resumed).toHaveURL(/\/ru\/onboarding$/);
  await expect(resumed.getByRole("heading", { name: "О вас" })).toBeVisible();
  await expect(resumed.getByText("Шаг 3 из 4")).toBeVisible();

  await waitForHydration(resumed);
  await resumed.getByLabel("Ваше имя").fill("Азиза К.");
  await resumed.getByLabel("Цель на день").selectOption("30");
  await resumed.getByRole("button", { name: "Продолжить" }).click();
  await expect(resumed.getByRole("heading", { name: "Ваш первый язык" })).toBeVisible();

  await waitForHydration(resumed);
  await resumed.getByRole("button", { name: "Начать учиться" }).click();
  await expect(resumed.getByText("Выберите язык.")).toBeVisible();
  await resumed.getByLabel("Язык для изучения").selectOption("ja");
  await resumed.getByLabel("Ваш уровень").selectOption({ label: "N4" });
  await resumed.getByRole("button", { name: "Начать учиться" }).click();

  await expect(resumed).toHaveURL(/\/ru\/dashboard$/);
  await expect(resumed.getByTestId("account-name")).toHaveText("Азиза К.");
  // Finished: onboarding is no longer reachable.
  await resumed.goto("/ru/onboarding");
  await expect(resumed).toHaveURL(/\/ru\/dashboard$/);
  await context.close();
});

test("tutor: goes back once, then opens a personal teaching space", async ({ page }) => {
  await signUpToOnboarding(page, uniqueEmail("onb-teach"));
  await waitForHydration(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await chooseIntent(page, /I teach on my own/);
  await expect(page.getByRole("heading", { name: "About you" })).toBeVisible();

  await waitForHydration(page);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "What brings you to AceLingo?" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /I teach on my own/ })).toBeChecked();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "About you" })).toBeVisible();
  await waitForHydration(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your teaching space" })).toBeVisible();
  await page.getByRole("button", { name: "Create my teaching space" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
});

test("founder: creates a language school with a suggested address", async ({ page }) => {
  await signUpToOnboarding(page, uniqueEmail("onb-school"));
  await waitForHydration(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await chooseIntent(page, /I run a school or a team/);
  await waitForHydration(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your organization" })).toBeVisible();

  await waitForHydration(page);
  const unique = Date.now().toString(36);
  await page.getByLabel("Organization name").fill(`Samarkand Centre ${unique}`);
  await expect(page.getByLabel("Web address")).toHaveValue(`samarkand-centre-${unique}`);
  await page.getByLabel("Type").selectOption("language_school");
  await expect(page.getByLabel("Country")).toHaveValue("UZ");
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
});

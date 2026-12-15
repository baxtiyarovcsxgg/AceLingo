import { expect, test } from "@playwright/test";
import { signIn, signUpAndConfirm, uniqueEmail, waitForHydration } from "./helpers";

/**
 * Task 1.21: the dashboard, "My languages" and settings show and change real data only.
 * Each test signs up its own user, because these tests change the account.
 */
test.use({ storageState: { cookies: [], origins: [] } });

test("the dashboard shows the account's own languages, goal and organizations", async ({
  page,
}) => {
  await signUpAndConfirm(page, uniqueEmail("dash"));
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("Hello, Aziza K.").filter({ visible: true })).toBeVisible();

  const languages = page.getByRole("region", { name: "Your languages" });
  await expect(languages.getByRole("listitem")).toHaveCount(1);
  await expect(languages.getByRole("listitem")).toContainText("Español");
  await expect(languages.getByRole("listitem")).toContainText("Primary");
  await expect(languages.getByRole("listitem")).toContainText("Level not set");

  const goal = page.getByRole("region", { name: "Daily goal" });
  await expect(goal).toContainText("15 minutes a day");
  await expect(goal.getByRole("link", { name: "Change in settings" })).toHaveAttribute(
    "href",
    "/en/settings",
  );
  await expect(page.getByRole("region", { name: "Your organizations" })).toContainText(
    "You are not a member of a school or teaching space.",
  );
  // Courses do not exist yet, so the card says so instead of offering a button.
  await expect(page.getByText("Courses are on their way")).toBeVisible();

  await languages.getByRole("link", { name: "Manage languages" }).click();
  await expect(page).toHaveURL(/\/en\/languages$/);
  await expect(page.getByRole("heading", { level: 1, name: "My languages" })).toBeVisible();
});

test("a learner sets levels, adds a language, changes the primary one, archives and restores", async ({
  page,
}) => {
  await signUpAndConfirm(page, uniqueEmail("langs"));
  await page.goto("/en/languages");
  await waitForHydration(page);

  const spanish = page.getByRole("listitem", { name: "Español" });
  await expect(spanish).toContainText("Primary");
  // The primary language cannot be archived, so the button is not offered.
  await expect(spanish.getByRole("button", { name: "Archive" })).toHaveCount(0);
  await spanish.getByLabel("Your level").selectOption({ label: "B1" });
  await spanish.getByRole("button", { name: "Save level" }).click();
  await expect(spanish.getByRole("status")).toHaveText("Saved.");

  await page.getByLabel("Language", { exact: true }).last().selectOption("ja");
  await page.getByLabel("Your level (optional)").selectOption({ label: "N4" });
  await page.getByRole("button", { name: "Add language" }).click();
  const japanese = page.getByRole("listitem", { name: "日本語" });
  await expect(japanese).toBeVisible();
  await expect(japanese.getByLabel("Your level")).toHaveValue(/.+/);
  await expect(japanese.getByLabel("Your level").locator("option:checked")).toHaveText("N4");

  await japanese.getByRole("button", { name: "Make primary" }).click();
  await expect(japanese).toContainText("Primary");
  await expect(spanish).not.toContainText("Primary");

  await spanish.getByRole("button", { name: "Archive" }).click();
  const archived = page.getByRole("region", { name: "Archived" });
  await expect(archived.getByRole("listitem", { name: "Español" })).toBeVisible();
  await archived.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("region", { name: "Archived" })).toHaveCount(0);

  await japanese.getByRole("button", { name: "Pause" }).click();
  await expect(japanese).toContainText("Paused");

  // The level history and states survive a reload, because they live in the database.
  await page.reload();
  await expect(page.getByRole("listitem", { name: "日本語" })).toContainText("Paused");
  await expect(
    page
      .getByRole("listitem", { name: "Español" })
      .getByLabel("Your level")
      .locator("option:checked"),
  ).toHaveText("B1");

  await page.goto("/en/dashboard");
  const card = page.getByRole("region", { name: "Your languages" });
  await expect(card.getByRole("listitem").first()).toContainText("日本語");
  await expect(card.getByRole("listitem").first()).toContainText("Level: N4");
  await expect(card).toContainText("Level: B1");
});

test("settings change the name, goal, time zone, theme and interface language", async ({
  page,
}) => {
  await signUpAndConfirm(page, uniqueEmail("settings"));
  await page.goto("/en/settings");
  await waitForHydration(page);

  await page.getByLabel("Your name").fill(" ");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();

  await page.getByLabel("Your name").fill("Aziza Karimova");
  await page.getByLabel("Daily goal").selectOption("30");
  await page.getByLabel("Time zone").selectOption("Asia/Tashkent");
  await page.getByLabel("Theme").selectOption("dark");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Changes saved." })).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  // A new interface language reopens the page in that language.
  await page.getByLabel("Interface language").selectOption("ru");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/ru\/settings$/);
  await expect(page.getByRole("heading", { level: 1, name: "Настройки" })).toBeVisible();

  // A fresh load reads the stored values back. Roles skip the hidden previous route.
  await page.goto("/ru/settings");
  await expect(page.getByRole("textbox", { name: "Ваше имя" })).toHaveValue("Aziza Karimova");
  await expect(page.getByRole("combobox", { name: "Цель на день" })).toHaveValue("30");
  await expect(page.getByRole("combobox", { name: "Часовой пояс" })).toHaveValue("Asia/Tashkent");
  await expect(page.getByRole("combobox", { name: "Тема" })).toHaveValue("dark");
  await expect(page.getByRole("combobox", { name: "Язык интерфейса" })).toHaveValue("ru");

  await page.goto("/ru/dashboard");
  await expect(
    page.getByText("Здравствуйте, Aziza Karimova").filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Цель на день" })).toContainText("30 минут в день");
});

test("the saved language and theme are applied once at the next sign-in", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail("prefs");
  await signUpAndConfirm(page, email);
  await page.goto("/en/settings");
  await waitForHydration(page);
  await page.getByLabel("Interface language").selectOption("ru");
  await page.getByLabel("Theme").selectOption("dark");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/ru\/settings$/);

  // Another device, with no theme of its own, signing in from the English page.
  const other = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const device = await other.newPage();
  await signIn(device, email);
  await expect(device).toHaveURL(/\/ru\/dashboard$/);
  await expect(device.locator("html")).toHaveClass(/\bdark\b/);
  await expect
    .poll(async () => (await other.cookies()).map((c) => c.name))
    .not.toContain("acelingo-apply-prefs");

  // Choices made after sign-in stay: the stored ones are applied only once.
  await device.goto("/en/languages");
  await expect(device).toHaveURL(/\/en\/languages$/);
  await other.close();
});

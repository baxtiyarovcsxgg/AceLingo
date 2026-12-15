import { expect, type Locator, type Page, test } from "@playwright/test";
import { USER_STATE } from "./helpers";

// Every page here is viewed by a signed-in user (created by auth.setup.ts).
test.use({ storageState: USER_STATE });

const WIDTHS = [360, 768, 1280] as const;
const SHELLS = [
  { name: "marketing", path: "" },
  // Sign-in and sign-up redirect signed-in users, so the auth shell is checked on link-expired.
  { name: "auth", path: "/link-expired" },
  { name: "app", path: "/dashboard" },
] as const;
const LOCALES = [
  { locale: "en", dir: "ltr" },
  { locale: "ar", dir: "rtl" },
] as const;

/**
 * `page.goto` resolves on load, which can be before React has attached event handlers to
 * server-rendered controls. Interacting earlier is lost, so wait until React owns the element.
 */
async function waitForHydration(control: Locator) {
  await expect
    .poll(() =>
      control.evaluate((element) =>
        Object.keys(element).some((key) => key.startsWith("__reactProps$")),
      ),
    )
    .toBe(true);
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const { locale, dir } of LOCALES) {
  for (const shell of SHELLS) {
    for (const width of WIDTHS) {
      test(`${shell.name} shell, ${locale} (${dir}), ${width}px`, async ({ page }, testInfo) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}${shell.path}`);
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator("html")).toHaveAttribute("dir", dir);
        await expect(page.locator("main#main")).toBeVisible();
        await noHorizontalOverflow(page);

        if (shell.name === "app") {
          const sidebar = page.locator("aside");
          const menuButton = page.locator("header button[aria-haspopup='dialog']");
          if (width >= 1024) {
            await expect(sidebar).toBeVisible();
            await expect(menuButton).toBeHidden();
          } else {
            await expect(sidebar).toBeHidden();
            await expect(menuButton).toBeVisible();
          }
        }

        // Saved under test-results/ and uploaded by CI as the "shell-screenshots" artifact.
        await page.screenshot({
          fullPage: true,
          path: testInfo.outputPath(`${shell.name}-${locale}-${width}.png`),
        });
      });
    }
  }
}

test("the skip link is the first tab stop and moves focus to main", async ({ page }) => {
  await page.goto("/en/dashboard");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();
});

test("the mobile menu opens, traps focus, closes on Escape and restores focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/en/dashboard");
  const trigger = page.getByRole("button", { name: "Open menu" });
  await waitForHydration(trigger);
  await trigger.focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Tabbing many times never leaves the drawer.
  for (let i = 0; i < 8; i++) await page.keyboard.press("Tab");
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("the RTL sidebar sits on the right", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/ar/dashboard");
  const box = await page.locator("aside").boundingBox();
  expect(box!.x).toBeGreaterThan(1280 / 2);
});

test("planned features are not dead links", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/en/dashboard");
  const nav = page.getByRole("navigation", { name: "App" });
  // Only built pages are links (tasks 1.15, 1.21).
  await expect(nav.getByRole("link")).toHaveText([
    "Dashboard",
    "My languages",
    "Security",
    "Settings",
  ]);
  await expect(nav.locator("[aria-disabled='true']", { hasText: "Vocabulary" })).toHaveCount(1);
});

test("changing the language keeps the page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/en/dashboard");
  const language = page.getByLabel("Language", { exact: true });
  await waitForHydration(language);
  await language.selectOption("de");
  await expect(page).toHaveURL(/\/de\/dashboard$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
});

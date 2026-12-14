import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  "/en/dev/tokens",
  "/en/dev/typography",
  "/en/dev/ui",
  "/ar/dev/ui",
  "/en",
  "/ar",
  "/ja",
  "/en/sign-in",
  "/en/dashboard",
  "/ar/dashboard",
];
const SCHEMES = ["light", "dark"] as const;

for (const path of PAGES) {
  for (const colorScheme of SCHEMES) {
    test(`${path} has no WCAG 2.2 AA violations in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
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
    });
  }
}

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

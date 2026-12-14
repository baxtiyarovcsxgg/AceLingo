import { expect, type Page } from "@playwright/test";

/** Shared helpers for tests that need real accounts on the local Supabase stack. */
export const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
export const PASSWORD = "correct-horse-battery-9";

export function uniqueEmail(tag: string) {
  return `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

export async function confirmationLink(email: string) {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const search = await fetch(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
        ).then((r) => r.json() as Promise<{ messages: { ID: string }[] }>);
        const id = search.messages[0]?.ID;
        if (!id) return undefined;
        const message = await fetch(`${MAILPIT}/api/v1/message/${id}`).then(
          (r) => r.json() as Promise<{ HTML: string }>,
        );
        link = /href="([^"]+auth\/confirm[^"]+)"/.exec(message.HTML)?.[1]?.replaceAll("&amp;", "&");
        return link;
      },
      { timeout: 15_000 },
    )
    .toBeTruthy();
  return link!;
}

export async function waitForHydration(page: Page) {
  await expect
    .poll(() =>
      page
        .locator("form button[type=submit]")
        .first()
        .evaluate((el) => Object.keys(el).some((key) => key.startsWith("__reactProps$"))),
    )
    .toBe(true);
}

export async function fillSignUp(
  page: Page,
  values: { name?: string; email: string; country?: string; year?: string; month?: string },
) {
  await page.goto("/en/sign-up");
  await waitForHydration(page);
  await page.getByLabel("Your name").fill(values.name ?? "Test Learner");
  await page.getByLabel("Email").fill(values.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Country of residence").selectOption(values.country ?? "UZ");
  await page.getByLabel("Month", { exact: true }).selectOption(values.month ?? "5");
  await page.getByLabel("Year", { exact: true }).selectOption(values.year ?? "1990");
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole("button", { name: "Create account" }).click();
}

export async function signUpAndConfirm(page: Page, email: string) {
  await fillSignUp(page, { email, name: "Aziza K." });
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const link = await confirmationLink(email);
  await page.goto(link);
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  return link;
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/en/sign-in");
  await waitForHydration(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Storage state of a confirmed, eligible user created by auth.setup.ts. */
export const USER_STATE = "tests/e2e/.auth/user.json";

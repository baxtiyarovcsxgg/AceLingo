import { expect, type Page, test } from "@playwright/test";
import {
  completeOnboarding,
  createPendingAccount,
  signIn,
  uniqueEmail,
  waitForHydration,
} from "./helpers";

/**
 * Google sign-in and the eligibility step. Google itself can't be reached from tests, so the
 * first test stops at Supabase Auth's authorize endpoint and checks what the app sent there;
 * the full round trip is checked with a Google test account on staging (task 1.14).
 */
test.use({ storageState: { cookies: [], origins: [] } });

async function declare(page: Page, country: string) {
  await waitForHydration(page);
  await page.getByLabel("Country of residence").selectOption(country);
  await page.getByLabel("Month", { exact: true }).selectOption("5");
  await page.getByLabel("Year", { exact: true }).selectOption("1990");
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}

test("the Google button starts PKCE sign-in through Supabase Auth", async ({ page, context }) => {
  let authorize: URL | undefined;
  await page.route("**/auth/v1/authorize**", async (route) => {
    authorize = new URL(route.request().url());
    await route.fulfill({ status: 200, contentType: "text/plain", body: "stopped before Google" });
  });

  await page.goto("/en/sign-up");
  await waitForHydration(page);
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect.poll(() => authorize?.searchParams.get("provider")).toBe("google");
  expect(authorize!.searchParams.get("redirect_to")).toBe("http://localhost:3100/en/auth/callback");
  expect(authorize!.searchParams.get("code_challenge")).toBeTruthy();
  expect(authorize!.searchParams.get("code_challenge_method")?.toLowerCase()).toBe("s256");
  // The PKCE verifier stays on this device, for the callback to exchange the code.
  const cookies = await context.cookies();
  expect(cookies.map((c) => c.name).some((name) => name.endsWith("-code-verifier"))).toBe(true);
});

test("a failed or replayed Google return lands on a page that explains it", async ({ page }) => {
  await page.goto("/en/auth/callback");
  await expect(page).toHaveURL(/\/en\/sign-in-failed$/);
  await page.goto("/en/auth/callback?code=not-a-real-code");
  await expect(page).toHaveURL(/\/en\/sign-in-failed$/);
  await expect(page.getByRole("heading", { name: "Google sign-in didn't finish" })).toBeVisible();
});

test("a new Google account declares once, sets up, then reaches the dashboard", async ({
  page,
}) => {
  const email = uniqueEmail("google");
  await createPendingAccount(email);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "One more step" })).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveText("Gulnora G.");

  // The terms are required before anything is stored.
  await waitForHydration(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Accept the terms to continue.")).toBeVisible();

  await declare(page, "UZ");
  await expect(page).toHaveURL(/\/en\/onboarding$/);
  await completeOnboarding(page);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
});

test("a Google account from a country not yet open can't continue", async ({ page }) => {
  const email = uniqueEmail("google-fr");
  await createPendingAccount(email);
  await signIn(page, email);
  await expect(page.getByRole("heading", { level: 1, name: "One more step" })).toBeVisible();

  await declare(page, "FR");
  await expect(
    page.getByRole("heading", { level: 1, name: "This account can't be used" }),
  ).toBeVisible();
});

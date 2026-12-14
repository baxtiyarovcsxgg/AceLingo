import { expect, test } from "@playwright/test";
import {
  fillSignUp,
  PASSWORD,
  signIn,
  signUpAndConfirm,
  uniqueEmail,
  waitForHydration,
} from "./helpers";

/**
 * Email sign-up, confirmation, sign-in, sign-out and session refresh against a local Supabase
 * stack (`pnpm db:start`), reading confirmation emails from its Mailpit inbox.
 */
test.describe.configure({ mode: "parallel" });
// Every test here starts signed out.
test.use({ storageState: { cookies: [], origins: [] } });

test("sign up, confirm by email, sign out and sign in again", async ({ page }) => {
  const email = uniqueEmail("flow");
  await signUpAndConfirm(page, email);
  await expect(page.getByTestId("account-name")).toHaveText("Aziza K.");
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await page.goto("/en/dashboard");
  await expect(page).toHaveURL(/\/en\/sign-in$/);

  await signIn(page, email);
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await page.reload();
  await expect(page.getByTestId("account-name")).toHaveText("Aziza K.");
});

test("a wrong password is refused without saying which part was wrong", async ({ page }) => {
  const email = uniqueEmail("wrongpw");
  await signUpAndConfirm(page, email);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en$/);

  await signIn(page, email, "not-the-password-1");
  await expect(page.locator("[data-slot=alert]")).toHaveText("The email or password is incorrect.");
  await expect(page).toHaveURL(/\/en\/sign-in$/);

  await signIn(page, uniqueEmail("nobody"), PASSWORD);
  await expect(page.locator("[data-slot=alert]")).toHaveText("The email or password is incorrect.");
});

test("signing in before confirming asks for the email link and can resend it", async ({ page }) => {
  const email = uniqueEmail("unconfirmed");
  await fillSignUp(page, { email });
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  await signIn(page, email);
  await expect(page.locator("[data-slot=alert]")).toContainText("Confirm your email first");
  // Local Supabase allows one confirmation email per address per second (auth.email.max_frequency).
  await page.waitForTimeout(1_100);
  await page.getByRole("button", { name: "Send the link again" }).click();
  await expect(page.getByRole("status")).toContainText("a new link is on its way");
});

test("a confirmation link works once; reused or tampered links land on the expired page", async ({
  page,
}) => {
  const email = uniqueEmail("reuse");
  const link = await signUpAndConfirm(page, email);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en$/);

  await page.goto(link);
  await expect(page).toHaveURL(/\/en\/link-expired$/);
  await expect(
    page.getByRole("heading", { name: "This link has expired or was already used" }),
  ).toBeVisible();

  await page.goto("/en/auth/confirm?token_hash=forged&type=email");
  await expect(page).toHaveURL(/\/en\/link-expired$/);
  await page.goto("/en/auth/confirm?token_hash=x&type=recovery");
  await expect(page).toHaveURL(/\/en\/link-expired$/);
});

test("sign-up is refused in a country without reviewed age rules", async ({ page }) => {
  await fillSignUp(page, { email: uniqueEmail("country"), country: "FR" });
  await expect(page.locator("[data-slot=alert]")).toContainText(
    "AceLingo isn't open in this country yet",
  );
});

test("sign-up is refused below the country's consent age", async ({ page }) => {
  const year = String(new Date().getUTCFullYear() - 12);
  await fillSignUp(page, { email: uniqueEmail("young"), year });
  await expect(page.locator("[data-slot=alert]")).toContainText("below the age");
});

test("the form explains each missing field before sending anything", async ({ page }) => {
  await page.goto("/en/sign-up");
  await waitForHydration(page);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
  await expect(page.getByText("Choose your country.")).toBeVisible();
  await expect(page.getByText("Accept the terms to continue.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
});

test("an expired access token is refreshed by the proxy", async ({ page, context }) => {
  await signUpAndConfirm(page, uniqueEmail("refresh"));

  // @supabase/ssr stores the session as base64url JSON, split into .0, .1, ... cookies.
  const readSession = async () => {
    const chunks = (await context.cookies())
      .filter((c) => /^sb-[^-]+-auth-token\.\d+$/.test(c.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    const joined = chunks.map((c) => c.value).join("");
    const session = JSON.parse(
      Buffer.from(joined.replace(/^base64-/, ""), "base64url").toString("utf8"),
    ) as { access_token: string; expires_at: number };
    return { chunks, session };
  };
  const before = await readSession();
  expect(before.chunks.length, "session cookie chunks").toBeGreaterThan(0);

  // Pretend the access token expired a minute ago; the refresh token is still valid.
  const expired = { ...before.session, expires_at: Math.floor(Date.now() / 1000) - 60 };
  const encoded = `base64-${Buffer.from(JSON.stringify(expired)).toString("base64url")}`;
  const size = before.chunks[0]!.value.length;
  const pieces = Array.from({ length: Math.ceil(encoded.length / size) }, (_, i) =>
    encoded.slice(i * size, (i + 1) * size),
  );
  const base = before.chunks[0]!.name.replace(/\.0$/, "");
  await context.clearCookies({ name: new RegExp(`^${base}\\.`) });
  await context.addCookies(
    pieces.map((value, i) => ({ ...before.chunks[0]!, name: `${base}.${i}`, value })),
  );

  await page.goto("/en/dashboard");
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.getByTestId("account-name")).toBeVisible();
  const after = await readSession();
  expect(after.session.access_token).not.toBe(before.session.access_token);
  expect(after.session.expires_at).toBeGreaterThan(Math.floor(Date.now() / 1000));
});

test("signed-out visitors are sent from app pages to sign-in", async ({ page }) => {
  await page.goto("/ar/dashboard");
  await expect(page).toHaveURL(/\/ar\/sign-in$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

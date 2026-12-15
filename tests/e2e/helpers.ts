import { createHmac } from "node:crypto";
import { type BrowserContext, expect, type Page } from "@playwright/test";

/** Shared helpers for tests that need real accounts on the local Supabase stack. */
export const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
export const PASSWORD = "correct-horse-battery-9";

export function uniqueEmail(tag: string) {
  return `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

/** The newest link to `path` in an email sent to `email`, read from the local Mailpit. */
export async function emailLink(email: string, path: string) {
  const pattern = new RegExp(`href="([^"]+${path}[^"]+)"`);
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const search = await fetch(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
        ).then((r) => r.json() as Promise<{ messages: { ID: string }[] }>);
        for (const { ID } of search.messages) {
          const message = await fetch(`${MAILPIT}/api/v1/message/${ID}`).then(
            (r) => r.json() as Promise<{ HTML: string }>,
          );
          link = pattern.exec(message.HTML)?.[1]?.replaceAll("&amp;", "&");
          if (link) return link;
        }
        return undefined;
      },
      { timeout: 15_000 },
    )
    .toBeTruthy();
  return link!;
}

export function confirmationLink(email: string) {
  return emailLink(email, "auth/confirm");
}

export function recoveryLink(email: string) {
  return emailLink(email, "auth/recovery");
}

/** Waits until React owns every submit button, so typed values and clicks are not lost. */
export async function waitForHydration(page: Page) {
  await expect
    .poll(() =>
      page
        .locator("form button[type=submit]")
        .evaluateAll(
          (buttons) =>
            buttons.length > 0 &&
            buttons.every((el) => Object.keys(el).some((key) => key.startsWith("__reactProps$"))),
        ),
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

/** Signs up and follows the confirmation link; the new account lands on onboarding. */
export async function signUpToOnboarding(page: Page, email: string) {
  await fillSignUp(page, { email, name: "Aziza K." });
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const link = await confirmationLink(email);
  await page.goto(link);
  await expect(page).toHaveURL(/\/en\/onboarding$/);
  return link;
}

export async function signUpAndConfirm(page: Page, email: string) {
  const link = await signUpToOnboarding(page, email);
  await completeOnboarding(page);
  return link;
}

/** The quickest path through onboarding: English, learner, Spanish without a level. */
export async function completeOnboarding(page: Page) {
  await expect(page.getByRole("heading", { name: "Choose your language" })).toBeVisible();
  await waitForHydration(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "What brings you to AceLingo?" })).toBeVisible();
  await waitForHydration(page);
  await page.getByRole("radio", { name: /I want to learn a language/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "About you" })).toBeVisible();
  await waitForHydration(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your first language" })).toBeVisible();
  await waitForHydration(page);
  await page.getByLabel("Language to learn").selectOption("es");
  await page.getByRole("button", { name: "Start learning" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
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

/** The Supabase session cookie: @supabase/ssr stores base64url JSON split into .0, .1, ... */
export async function readSession(context: BrowserContext) {
  const chunks = (await context.cookies())
    .filter((c) => /^sb-[^-]+-auth-token\.\d+$/.test(c.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  const joined = chunks.map((c) => c.value).join("");
  const session = JSON.parse(
    Buffer.from(joined.replace(/^base64-/, ""), "base64url").toString("utf8"),
  ) as { access_token: string; expires_at: number };
  return { chunks, session };
}

/** Pretends the access token expired a minute ago, so the next request must use the refresh token. */
export async function expireAccessToken(context: BrowserContext) {
  const { chunks, session } = await readSession(context);
  const expired = { ...session, expires_at: Math.floor(Date.now() / 1000) - 60 };
  const encoded = `base64-${Buffer.from(JSON.stringify(expired)).toString("base64url")}`;
  const size = chunks[0]!.value.length;
  const pieces = Array.from({ length: Math.ceil(encoded.length / size) }, (_, i) =>
    encoded.slice(i * size, (i + 1) * size),
  );
  const base = chunks[0]!.name.replace(/\.0$/, "");
  await context.clearCookies({ name: new RegExp(`^${base}\\.`) });
  await context.addCookies(
    pieces.map((value, i) => ({ ...chunks[0]!, name: `${base}.${i}`, value })),
  );
}

/**
 * Creates an account the way Google sign-in does: provider `google`, no age declaration, so it
 * waits on the eligibility step. Uses the local stack's secret key through the Auth admin API
 * (tests only; the app never holds this key). A password lets the test sign in without Google.
 */
export async function createPendingAccount(email: string, password = PASSWORD) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
  const key = process.env.E2E_SUPABASE_SECRET_KEY;
  if (!key) throw new Error("E2E_SUPABASE_SECRET_KEY is not set (see README, end-to-end tests)");
  const response = await fetch(`${url}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      app_metadata: { provider: "google", providers: ["google"] },
      user_metadata: { full_name: "Gulnora G." },
    }),
  });
  expect(response.status, await response.clone().text()).toBe(200);
}

/**
 * RFC 6238 TOTP code (SHA-1, 30-second step, 6 digits), as authenticator apps compute it.
 * `offsetSteps` picks a neighbouring window, so a test never reuses a code Auth has seen.
 */
export function totpCode(secretBase32: string, offsetSteps = 0, now = Date.now()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secretBase32.replace(/=+$/, "").toUpperCase()) {
    const value = alphabet.indexOf(char);
    if (value < 0) throw new Error("secret is not base32");
    bits += value.toString(2).padStart(5, "0");
  }
  const key = Buffer.from(
    Array.from({ length: Math.floor(bits.length / 8) }, (_, i) =>
      parseInt(bits.slice(i * 8, i * 8 + 8), 2),
    ),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000) + offsetSteps));
  const hmac = createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binary = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(binary).padStart(6, "0");
}

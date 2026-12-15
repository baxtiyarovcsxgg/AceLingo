import { expect, type Page, test } from "@playwright/test";
import { USER_STATE } from "./helpers";

/**
 * Task 1.23: every page sends a CSP whose scripts need a per-request nonce, the pages run
 * under it without a single violation, and the static security headers are present.
 */

async function collectViolations(page: Page) {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(
        `Content Security Policy violation: ${event.violatedDirective} ${event.blockedURI}`,
      );
    });
  });
  return violations;
}

const PUBLIC_PAGES = ["/en", "/ar", "/en/sign-in", "/en/sign-up", "/en/forgot-password"];
const APP_PAGES = ["/en/dashboard", "/en/languages", "/en/settings", "/en/security"];

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the policy needs a fresh nonce for scripts and sends the other headers", async ({
    request,
  }) => {
    const first = await request.get("/en/sign-in");
    const second = await request.get("/en/sign-in");
    const policy = first.headers()["content-security-policy"]!;
    const script = /script-src ([^;]*)/.exec(policy)![1]!;
    expect(script).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(second.headers()["content-security-policy"]).not.toBe(policy);

    const headers = first.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  for (const path of PUBLIC_PAGES) {
    test(`${path} runs without CSP violations`, async ({ page }) => {
      const violations = await collectViolations(page);
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(violations).toEqual([]);
    });
  }
});

test.describe("signed in", () => {
  test.use({ storageState: USER_STATE });
  for (const path of APP_PAGES) {
    test(`${path} runs without CSP violations`, async ({ page }) => {
      const violations = await collectViolations(page);
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(violations).toEqual([]);
    });
  }
});

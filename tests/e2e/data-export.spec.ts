import { expect, test } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { readSession, signUpAndConfirm, uniqueEmail, waitForHydration } from "./helpers";

/**
 * Task 1.22: a user exports their data with only their own session, and another user's
 * session can neither read nor delete that file (architecture U2 export test).
 */
test.use({ storageState: { cookies: [], origins: [] } });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

test("a user exports their data and nobody else can read the file", async ({ page, browser }) => {
  await signUpAndConfirm(page, uniqueEmail("export"));
  await page.goto("/en/settings");
  await waitForHydration(page);
  const privacy = page.getByRole("region", { name: "Privacy" });
  await privacy.getByRole("button", { name: "Export my data" }).click();

  const link = privacy.getByRole("link", { name: "download it" });
  await expect(link).toBeVisible({ timeout: 15_000 });
  await expect(privacy.getByRole("button", { name: "Export my data" })).toBeDisabled();
  await expect(privacy).toContainText("You can request a new export after");

  const response = await page.request.get((await link.getAttribute("href"))!);
  expect(response.status()).toBe(200);
  const files = unzipSync(new Uint8Array(await response.body()));
  expect(Object.keys(files)).toEqual(
    expect.arrayContaining(["README.txt", "profiles.json", "learner_languages.json"]),
  );
  expect(JSON.parse(strFromU8(files["profiles.json"]!))).toEqual([
    expect.objectContaining({ display_name: "Aziza K." }),
  ]);
  expect(JSON.parse(strFromU8(files["learner_languages.json"]!))).toEqual([
    expect.objectContaining({ language_code: "es", is_primary: true }),
  ]);
  expect(JSON.parse(strFromU8(files["data_requests.json"]!))).toEqual([
    expect.objectContaining({ kind: "export" }),
  ]);
  const path = new URL((await link.getAttribute("href"))!).pathname.replace(
    /^.*\/object\/sign\/exports\//,
    "",
  );
  expect(path).toMatch(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.zip$/);

  // A second user, with their own session, tries the first user's file directly.
  const other = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const otherPage = await other.newPage();
  await signUpAndConfirm(otherPage, uniqueEmail("export-other"));
  const { session } = await readSession(other);
  const headers = { apikey: KEY, Authorization: `Bearer ${session.access_token}` };
  const read = await otherPage.request.get(
    `${SUPABASE_URL}/storage/v1/object/authenticated/exports/${path}`,
    { headers },
  );
  expect(read.status()).toBeGreaterThanOrEqual(400);
  const sign = await otherPage.request.post(
    `${SUPABASE_URL}/storage/v1/object/sign/exports/${path}`,
    { headers, data: { expiresIn: 60 } },
  );
  expect(sign.status()).toBeGreaterThanOrEqual(400);
  await otherPage.request.delete(`${SUPABASE_URL}/storage/v1/object/exports`, {
    headers,
    data: { prefixes: [path] },
  });
  await other.close();

  // The owner's link still works: the other user's delete removed nothing.
  expect((await page.request.get((await link.getAttribute("href"))!)).status()).toBe(200);
});

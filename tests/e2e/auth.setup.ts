import { test as setup } from "@playwright/test";
import { signUpAndConfirm, uniqueEmail, USER_STATE } from "./helpers";

/** Signs up and confirms one user through the real flow, for tests of signed-in pages. */
setup("create a signed-in user", async ({ page }) => {
  await signUpAndConfirm(page, uniqueEmail("shell"));
  await page.context().storageState({ path: USER_STATE });
});

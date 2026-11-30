import { expect, type Page } from "@playwright/test";

export const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@reevene.local";
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "adminpassword123";

/**
 * Waits until the browser has actually left the login page.
 *
 * Matching the destination with a regex is not enough: `/admin/login` itself
 * satisfies a pattern that looks for `/admin`, so the wait resolves instantly
 * and the caller reads the URL before the submit has been processed.
 */
async function waitForPostLogin(page: Page): Promise<void> {
  await page.waitForURL((url) => !url.pathname.startsWith("/admin/login"), {
    timeout: 30_000,
  });
}

/**
 * Fills and submits the sign-in form.
 *
 * The form is client-rendered, so a fill that lands before hydration updates
 * React state but not the controlled inputs, and the submit then posts empty
 * strings. Waiting for a `__react*` key on the input is the cheapest reliable
 * proof that hydration has attached.
 */
export async function submitLogin(page: Page): Promise<void> {
  await page.goto("/admin/login");
  await page.waitForFunction(() => {
    const input = document.querySelector("#email");
    return Boolean(input && Object.keys(input).some((k) => k.startsWith("__react")));
  });

  await page.fill("#email", ADMIN_EMAIL);
  await page.fill("#password", ADMIN_PASSWORD);
  await page.getByRole("button", { name: /^masuk$/i }).click();
  await waitForPostLogin(page);
}

/** Signs in as the seeded admin and lands on the dashboard. */
export async function loginAsAdmin(page: Page): Promise<void> {
  await submitLogin(page);
  await expect(page).toHaveURL(/\/admin$/);
}

/** Clears any existing session, then signs in as the admin. */
export async function signIn(page: Page): Promise<void> {
  await page.context().clearCookies();
  await submitLogin(page);
}

import { expect, test } from "@playwright/test";
import { dbStatus, signInThroughVerify } from "./fixtures/auth";
import { people, seedExchange } from "./fixtures/exchange-seed";
import { AUTH_COOKIE_NAME } from "../../lib/supabase/cookie-options";
import { parseOrigin } from "../../lib/site-origins";

// Two domains, one session (task two-domain-auth, owner decision 2026-12-09; AC-1, AC-3, AC-9..AC-15).
// Runs only with BOTH origins set; otherwise every test skips with the reason. A hosts file is not
// needed: Chromium is told to resolve both names to this machine. Put this in .env.local first:
//   MAIN_ORIGIN=http://unwrap.test:3100
//   APP_ORIGIN=http://app.unwrap.test:3100
//   NEXT_PUBLIC_AUTH_COOKIE_DOMAIN=unwrap.test
//   ALLOWED_DEV_ORIGINS=unwrap.test,app.unwrap.test
// and start `next dev` on that port with the same values (this project's webServer reads .env.local).
// Tests that sign in also need the database (dbStatus), and delete their throwaway users afterwards.

const MAIN = parseOrigin(process.env.MAIN_ORIGIN);
const APP = parseOrigin(process.env.APP_ORIGIN);
const ready = MAIN !== null && APP !== null && MAIN !== APP;
const mainHost = MAIN ? new URL(MAIN).hostname : "unwrap.test";
const appHost = APP ? new URL(APP).hostname : "app.unwrap.test";

test.use({
  launchOptions: { args: [`--host-resolver-rules=MAP ${mainHost} 127.0.0.1,MAP ${appHost} 127.0.0.1`] },
});

test.describe("Two domains", () => {
  test.beforeEach(() => {
    test.skip(!ready, "Set MAIN_ORIGIN and APP_ORIGIN (see the header of this file).");
  });

  test("a signed-out visitor to an app page lands on Log in on the main domain (AC-12, AC-1)", async ({ page }) => {
    await page.goto(`${APP}/profile`);
    await expect(page).toHaveURL(`${MAIN}/login?next=%2Fprofile`);
  });

  test("main /home goes to Log in on the main domain, Landing stays on main, invite pages go to app (AC-1, AC-12)", async ({
    page,
  }) => {
    await page.goto(`${MAIN}/home`);
    await expect(page).toHaveURL(`${MAIN}/login?next=%2Fhome`);
    await page.goto(`${MAIN}/`);
    await expect(page).toHaveURL(`${MAIN}/`);
    await page.goto(`${MAIN}/i/not-a-real-token`);
    expect(new URL(page.url()).origin).toBe(APP);
  });

  test("the wrong domain answers 307 with the exact Location; a POST is never redirected (AC-1, AC-3)", async ({ playwright }) => {
    const mainPort = new URL(MAIN ?? "http://unwrap.test").port;
    const direct = `http://127.0.0.1:${mainPort}`;
    const api = await playwright.request.newContext();
    try {
      const wrong = await api.get(`${direct}/login?next=%2Fhome`, { headers: { host: new URL(APP ?? "http://x").host }, maxRedirects: 0 });
      expect(wrong.status()).toBe(307);
      expect(wrong.headers().location).toBe(`${MAIN}/login?next=%2Fhome`);
      const post = await api.post(`${direct}/login`, {
        headers: { host: new URL(APP ?? "http://x").host, "next-action": "0".repeat(40) },
        maxRedirects: 0,
        data: "[]",
      });
      expect(post.status()).not.toBe(307);
    } finally {
      await api.dispose();
    }
  });

  test.describe("signed in (needs the database)", () => {
    const cast = people();
    test.beforeAll(async () => {
      const status = await dbStatus();
      test.skip(!status.ready, status.ready ? "" : status.reason);
    });
    test.afterEach(async () => {
      await cast.cleanup();
    });

    test("Verify on main lands on app Home, signed in, with the cookie on the shared domain; log out returns to main Landing (AC-9, AC-13, AC-14)", async ({
      page,
      context,
    }) => {
      const person = await cast.newPerson("Amaka");
      await signInThroughVerify(context, page, person.email, { cookieUrl: MAIN ?? undefined });
      await expect(page).toHaveURL(`${APP}/home`);
      const session = (await context.cookies()).filter((c) => c.name === AUTH_COOKIE_NAME || c.name.startsWith(`${AUTH_COOKIE_NAME}.`));
      expect(session.length).toBeGreaterThan(0);
      for (const cookie of session) expect(cookie.domain.replace(/^\./, "")).toBe(mainHost);

      // AC-13: a signed-in visitor to Log in, Sign up or Verify on main goes to app Home.
      for (const path of ["/login", "/signup", "/verify"]) {
        await page.goto(`${MAIN}${path}`);
        await expect(page).toHaveURL(`${APP}/home`);
      }

      // AC-14: Log out on the app returns to main Landing and clears the cookie.
      await page.goto(`${APP}/profile`);
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Log out" }).click();
      await expect(page).toHaveURL(`${MAIN}/`);
      const left = (await context.cookies()).filter((c) => c.name.startsWith(AUTH_COOKIE_NAME) && c.value !== "");
      expect(left).toHaveLength(0);
      await page.goto(`${APP}/home`);
      await expect(page).toHaveURL(`${MAIN}/login?next=%2Fhome`);
    });

    test("a log-in with a deep link lands on that page on the app domain (AC-10)", async ({ page, context }) => {
      const person = await cast.newPerson("Obi");
      await signInThroughVerify(context, page, person.email, { next: "/wishlists", cookieUrl: MAIN ?? undefined });
      await expect(page).toHaveURL(`${APP}/wishlists`);
    });

    test("an invite sign-in on main lands on the app join page and joins automatically (AC-11)", async ({ page, context }) => {
      const organiser = await cast.newPerson("Chidi");
      const guest = await cast.newPerson("Ngozi");
      const exchange = await seedExchange(organiser, "Office exchange");
      await signInThroughVerify(context, page, guest.email, { next: `/i/${exchange.token}`, cookieUrl: MAIN ?? undefined });
      await expect(page).toHaveURL(new RegExp(`^${APP}/exchanges/${exchange.id}`), { timeout: 30_000 });
    });
  });
});

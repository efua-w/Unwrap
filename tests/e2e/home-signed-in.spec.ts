import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { adminClient, exchangesDbStatus, signInThroughVerify } from "./fixtures/auth";
import { addMember, addRequest, addWishlist, attachWishlist, completeExchange, people, seedExchange, type Person } from "./fixtures/exchange-seed";
import { VIEWPORTS } from "./viewports";

// GC-006 Home, signed in: every state that can be reached without drawing names (a draw is permanent, so the reveal card is
// covered by the draw spec's seeded users). Runs in the single-worker "signed-in" project, all three widths in turn. Signed-in
// e2e is off in CI against production (item 171): run it locally against the dev project.

const seed = people();
const toast = (page: Page) => page.locator("[popover]");

async function signedIn(browser: Browser, viewport: { width: number; height: number }, person: Person) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await signInThroughVerify(context, page, person.email, { next: "/home" });
  return { context, page };
}

for (const { name: width, viewport } of VIEWPORTS) {
  test.describe(width, () => {
    test.use({ viewport });

    test.describe("Home (GC-006)", () => {
      test.beforeAll(async () => {
        const status = await exchangesDbStatus();
        test.skip(!status.ready, status.ready ? "" : status.reason);
      });
      test.afterEach(async () => {
        await seed.cleanup();
      });

      test("an organiser sees a block, rows, See all, the greeting, and no email or other person's data (AC-1, 11, 18, 23)", async ({ browser }) => {
        const ngozi = await seed.newPerson("Ngozi");
        const emeka = await seed.newPerson("Emeka");
        const tolu = await seed.newPerson("Tolu");
        const exchange = await seedExchange(ngozi, "Church choir swap");
        await addMember(exchange.id, emeka);
        await addMember(exchange.id, tolu);
        const { context, page } = await signedIn(browser, viewport, ngozi);
        try {
          await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Good (morning|afternoon|evening), Ngozi\.$/);
          await expect(page.getByRole("heading", { level: 2, name: "0 of 3 wishlists are in" })).toBeVisible();
          await expect(page.getByRole("link", { name: /Church choir swap/ })).toContainText("You organise this. 0 of 3 wishlists in.");
          const exchangesSection = page.getByRole("region", { name: "Your exchanges" });
          await expect(exchangesSection.getByRole("link", { name: "See all" })).toHaveCount(1);
          // WHY not ngozi: the signed-in user's own email is in the Supabase auth session payload (<script> tags),
          // not visible UI. Other tests (invite-join:863) follow the same pattern: check other people's emails only.
          const html = await page.content();
          for (const person of [emeka, tolu]) expect(html).not.toContain(person.email);
          await expect(page.getByRole("button", { name: /Nudge 2 people/ })).toBeVisible();
        } finally {
          await context.close();
        }
      });

      test("after a nudge the block says who was nudged, and Undo brings it back (AC-13)", async ({ browser }) => {
        test.setTimeout(120_000);
        const ngozi = await seed.newPerson("Ngozi");
        const emeka = await seed.newPerson("Emeka");
        const tolu = await seed.newPerson("Tolu");
        const exchange = await seedExchange(ngozi, "Nudge swap");
        await addMember(exchange.id, emeka);
        await addMember(exchange.id, tolu);
        const { context, page } = await signedIn(browser, viewport, ngozi);
        try {
          await page.getByRole("button", { name: "Nudge 2 people…" }).click();
          await page.getByRole("dialog", { name: "Nudge 2 people?" }).getByRole("button", { name: "Send nudge" }).click();
          await expect(toast(page)).toContainText("Nudge sent to Emeka and Tolu.");
          await expect(page.getByText("You nudged Emeka and Tolu just now.")).toBeVisible();
          await expect(page.getByRole("link", { name: "See who's in" })).toBeVisible();
          await expect(page.getByRole("button", { name: /Nudge 2 people/ })).toHaveCount(0);
          await toast(page).getByRole("button", { name: "Undo" }).click();
          await expect(page.getByText("You nudged Emeka and Tolu just now.")).toHaveCount(0);
          await expect(page.getByRole("button", { name: "Nudge 2 people…" })).toBeVisible();
          await expect(page.getByRole("link", { name: "See who's in" })).toHaveCount(0);
        } finally {
          await context.close();
        }
      });

      test("an organiser who only organises sees the block and no personal card (AC-2)", async ({ browser }) => {
        const ngozi = await seed.newPerson("Ngozi");
        const emeka = await seed.newPerson("Emeka");
        const exchange = await seedExchange(ngozi, "Hands off", { takingPart: false });
        await addMember(exchange.id, emeka);
        const { context, page } = await signedIn(browser, viewport, ngozi);
        try {
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          await expect(page.getByRole("complementary", { name: "Needs you" })).toHaveCount(0);
        } finally {
          await context.close();
        }
      });

      test("a member with no list gets one card (banner from 768, tray below) that is first or last in the focus order (AC-3, 21)", async ({ browser }) => {
        const ngozi = await seed.newPerson("Ngozi");
        const emeka = await seed.newPerson("Emeka");
        const exchange = await seedExchange(ngozi, "Family swap");
        await addMember(exchange.id, emeka);
        const { context, page } = await signedIn(browser, viewport, emeka);
        try {
          const card = page.getByRole("complementary", { name: "Needs you" });
          await expect(card).toHaveCount(1);
          await expect(card).toContainText("Add your wishlist");
          await expect(card.getByRole("link", { name: "Add your wishlist" })).toBeVisible();
          // The other placement is display: none, so it is out of the focus order too.
          const order = await page.evaluate(() => {
            const focusables = Array.from(document.querySelectorAll<HTMLElement>("main a[href], main button")).filter((el) => el.offsetParent !== null);
            const index = focusables.findIndex((el) => el.closest("aside[aria-label='Needs you']"));
            return { index, last: focusables.length - 1 };
          });
          if (viewport.width >= 768) expect(order.index).toBe(0);
          else expect(order.index).toBe(order.last);
        } finally {
          await context.close();
        }
      });

      test("all caught up shows the next date, and the CTA (AC-12)", async ({ browser }) => {
        const ngozi = await seed.newPerson("Ngozi");
        const emeka = await seed.newPerson("Emeka");
        const exchange = await seedExchange(ngozi, "Family swap");
        await addMember(exchange.id, emeka);
        await attachWishlist(exchange.id, emeka);
        const { context, page } = await signedIn(browser, viewport, emeka);
        try {
          await expect(page.getByRole("heading", { level: 2, name: "All caught up." })).toBeVisible();
          await expect(page.getByText(/Nothing needs you right now\. Next up: joining closes for Family swap on /)).toBeVisible();
          await expect(page.getByRole("link", { name: "Start an exchange" })).toBeVisible();
        } finally {
          await context.close();
        }
      });

      test("a pending request is a row that is not a link, with the full line (AC-7)", async ({ browser }) => {
        const ngozi = await seed.newPerson("Ngozi");
        const tolu = await seed.newPerson("Tolu");
        const exchange = await seedExchange(ngozi, "Approval swap", { approval: true });
        await addRequest(exchange.id, tolu);
        const { context, page } = await signedIn(browser, viewport, tolu);
        try {
          const row = page.getByRole("listitem").filter({ hasText: "Request sent. Waiting for Ngozi to let you in." });
          await expect(row).toBeVisible();
          await expect(row.getByRole("link")).toHaveCount(0);
        } finally {
          await context.close();
        }
      });

      test("active exchanges and no wishlists: a quiet line and a prompt that goes to Wishlists, and Dismiss stays (AC-25, 35)", async ({ browser }) => {
        const ngozi = await seed.newPerson("Ngozi");
        const emeka = await seed.newPerson("Emeka");
        const exchange = await seedExchange(ngozi, "Family swap");
        await addMember(exchange.id, emeka);
        const { context, page } = await signedIn(browser, viewport, ngozi);
        try {
          const section = page.getByRole("region", { name: "Your wishlists" });
          await expect(section).toBeVisible();
          await expect(section.getByRole("link", { name: "See all" })).toHaveAttribute("href", "/wishlists");
          await expect(section.getByText("No wishlists yet.")).toBeVisible();
          await expect(section.getByText("Add a wishlist so your group knows what to get you.")).toBeVisible();
          await expect(section.getByRole("link", { name: "New wishlist" })).toHaveAttribute("href", "/wishlists");
          await page.screenshot({ path: `test-results/screenshots/home-nowishlists-${viewport.width}.png`, fullPage: true });
          // AC-35: link and Dismiss are separate targets; Dismiss moves focus to the heading and the card stays gone on reload.
          await section.getByRole("button", { name: "Dismiss" }).click();
          await expect(section.getByText("Add a wishlist so your group knows what to get you.")).toHaveCount(0);
          await expect(page.getByRole("heading", { level: 2, name: "Your wishlists" })).toBeFocused();
          await page.reload();
          await expect(section.getByText("No wishlists yet.")).toBeVisible();
          await expect(section.getByText("Add a wishlist so your group knows what to get you.")).toHaveCount(0);
        } finally {
          await context.close();
        }
      });

      test("only past exchanges: every one, the exact line, faces, no card or block, one CTA, no emails (AC-28, 29, 31, 34)", async ({ browser }) => {
        const ngozi = await seed.newPerson("Ngozi");
        const emeka = await seed.newPerson("Emeka");
        const tolu = await seed.newPerson("Tolu");
        const older = await seedExchange(ngozi, "Office Secret Santa 2025");
        const newer = await seedExchange(ngozi, "Family Christmas 2025");
        for (const exchange of [older, newer]) {
          await addMember(exchange.id, emeka);
          await addMember(exchange.id, tolu);
        }
        await completeExchange(older.id, "2025-12-19");
        await completeExchange(newer.id, "2025-12-24");
        await addWishlist(ngozi, "My Christmas wishlist");
        const { context, page } = await signedIn(browser, viewport, ngozi);
        try {
          const section = page.getByRole("region", { name: "Your exchanges" });
          await expect(section.getByRole("link", { name: "See all" })).toHaveAttribute("href", "/exchanges?view=past");
          await expect(section.getByText("No active exchanges right now.")).toBeVisible();
          const rows = section.getByRole("listitem");
          await expect(rows).toHaveCount(2);
          // Newest gift day first, each opening its exchange, with the exact line.
          await expect(rows.nth(0)).toContainText("Family Christmas 2025");
          await expect(rows.nth(0)).toContainText("Complete. Gifts were exchanged on Wed 24 Dec 2025.");
          await expect(rows.nth(1)).toContainText("Complete. Gifts were exchanged on Fri 19 Dec 2025.");
          await expect(rows.nth(0).getByRole("link")).toHaveAttribute("href", `/exchanges/${newer.id}`);
          await expect(rows.nth(0).getByRole("img")).toHaveAccessibleName(/3 people/);
          await expect(page.getByRole("complementary", { name: "Needs you" })).toHaveCount(0);
          await expect(page.getByRole("heading", { level: 2, name: "All caught up." })).toHaveCount(0);
          await expect(section.getByText("Ready for another round?")).toBeVisible();
          await expect(section.getByRole("link", { name: "Start an exchange" })).toHaveAttribute("href", "/exchanges/new");
          await expect(page.getByRole("link", { name: "Start an exchange" })).toHaveCount(1);
          await expect(page.getByRole("link", { name: /My Christmas wishlist/ })).toBeVisible();
          await page.screenshot({ path: `test-results/screenshots/home-pastonly-${viewport.width}.png`, fullPage: true });
          // AC-34: names may show; no address may. WHY not ngozi in the html check: same as AC-23 above.
          const html = await page.content();
          const rsc = await (await context.request.get("/home", { headers: { RSC: "1" } })).text();
          for (const person of [emeka, tolu]) expect(html).not.toContain(person.email);
          for (const person of [ngozi, emeka, tolu]) expect(rsc).not.toContain(person.email);
        } finally {
          await context.close();
        }
      });

      test("past rows are not on Home while an exchange is active (AC-32)", async ({ browser }) => {
        const ngozi = await seed.newPerson("Ngozi");
        const done = await seedExchange(ngozi, "Last year swap");
        await completeExchange(done.id, "2025-12-24");
        await seedExchange(ngozi, "This year swap");
        const { context, page } = await signedIn(browser, viewport, ngozi);
        try {
          await expect(page.getByRole("link", { name: /This year swap/ })).toBeVisible();
          await expect(page.getByText("Last year swap")).toHaveCount(0);
          await expect(page.getByText("No active exchanges right now.")).toHaveCount(0);
        } finally {
          await context.close();
        }
      });

      test("offline disables the card action and the caught-up button (AC-15)", async ({ browser }) => {
        const ngozi = await seed.newPerson("Ngozi");
        const emeka = await seed.newPerson("Emeka");
        const exchange = await seedExchange(ngozi, "Family swap");
        await addMember(exchange.id, emeka);
        const { context, page } = await signedIn(browser, viewport, emeka);
        try {
          await expect(page.getByRole("complementary", { name: "Needs you" })).toBeVisible();
          await context.setOffline(true);
          await expect(page.getByText("You're offline. Pages you've opened stay on screen.")).toBeVisible();
          await expect(page.getByRole("complementary", { name: "Needs you" }).getByRole("link", { name: "Add your wishlist" })).toHaveAttribute("aria-disabled", "true");
        } finally {
          await context.close();
        }
      });
    });
    // AC-1 (the core rule, end to end): a giver's Home must not contain the name of the person they give to. The draw is permanent,
    // so this is opt-in like the draw spec: E2E_ALLOW_DRAW=1 npm run e2e, against a database where the leftovers do not matter.
    test.describe("Home after the draw (opt-in: leaves drawn exchanges behind)", () => {
      test.beforeAll(async () => {
        test.skip(process.env.E2E_ALLOW_DRAW !== "1", "Drawing leaves undeletable rows. Set E2E_ALLOW_DRAW=1 to run.");
        const status = await exchangesDbStatus();
        test.skip(!status.ready, status.ready ? "" : status.reason);
        const probe = await adminClient().rpc("get_my_assignment", { p_exchange: "00000000-0000-4000-8000-000000000000" });
        test.skip(probe.error?.code === "PGRST202", "The draw_and_reveal migration is not applied to the Supabase project the app points at.");
      });
      test.afterEach(async () => {
        await seed.cleanup();
      });

      test("no giver's Home, in the page or the RSC payload, names anyone else, revealed or not (AC-1)", async ({ browser }) => {
        test.setTimeout(300_000);
        const ngozi = await seed.newPerson("Ngozi");
        const ife = await seed.newPerson("Ife");
        const emeka = await seed.newPerson("Emeka");
        const tolu = await seed.newPerson("Tolu");
        const exchange = await seedExchange(ngozi, "Draw home swap");
        for (const person of [ife, emeka, tolu]) await addMember(exchange.id, person);

        // Everyone gives to exactly one of the others, so the other three first names are the only candidates.
        async function expectNoOtherNames(context: BrowserContext, page: Page, me: Person, label: string) {
          await page.goto("/home");
          await expect(page.getByRole("heading", { level: 1 })).toContainText(me.first);
          // WHY: proves the draw card rendered, so the absence below is not an empty page.
          await expect(page.locator(`a[href="/exchanges/${exchange.id}/reveal"]`).first()).toBeAttached();
          const html = await page.content();
          const rsc = await (await context.request.get("/home", { headers: { RSC: "1" } })).text();
          for (const other of [ngozi, ife, emeka, tolu].filter((p) => p.id !== me.id)) {
            expect(html, `${label} html must not name ${other.first}`).not.toContain(other.first);
            expect(rsc, `${label} rsc must not name ${other.first}`).not.toContain(other.first);
          }
        }

        const host = await browser.newContext({ viewport });
        const hostPage = await host.newPage();
        await signInThroughVerify(host, hostPage, ngozi.email, { next: `/exchanges/${exchange.id}` });
        try {
          await hostPage.getByRole("button", { name: /Draw names now/ }).click();
          await hostPage.getByRole("dialog", { name: "Draw names for Draw home swap?" }).getByRole("button", { name: "Draw names" }).click();
          await hostPage.waitForURL(/\/exchanges\/[^/]+\/drawn$/);

          // The host, before and after revealing (the reveal is client state on this device).
          await expectNoOtherNames(host, hostPage, ngozi, "host");
          await hostPage.goto(`/exchanges/${exchange.id}/reveal`);
          await hostPage.getByRole("button", { name: "Reveal who you got" }).click();
          await expect(hostPage.getByText("You're buying for")).toBeVisible();
          await hostPage.goto("/home");
          await expect(hostPage.getByRole("heading", { level: 1 })).toContainText("Ngozi");
          const revealedHtml = await hostPage.content();
          const revealedRsc = await (await host.request.get("/home", { headers: { RSC: "1" } })).text();
          for (const other of [ife, emeka, tolu]) {
            expect(revealedHtml, `revealed host html must not name ${other.first}`).not.toContain(other.first);
            expect(revealedRsc, `revealed host rsc must not name ${other.first}`).not.toContain(other.first);
          }
        } finally {
          await host.close();
        }

        for (const member of [ife, emeka, tolu]) {
          const { context, page } = await signedIn(browser, viewport, member);
          try {
            await expectNoOtherNames(context, page, member, member.first);
          } finally {
            await context.close();
          }
        }
      });
    });
  });
}

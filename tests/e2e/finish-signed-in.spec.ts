import { expect, test, type Browser } from "@playwright/test";
import { adminClient, exchangesDbStatus, signInThroughVerify } from "./fixtures/auth";
import { addMember, people, seedExchange, ymdIn, type Person } from "./fixtures/exchange-seed";
import { VIEWPORTS } from "./viewports";

// Slice 15, signed in (GCO-013 Cancel exchange, GCO-014 Hand over organising, GCO-015 Complete and the never-drawn state). NEEDS the slice 15
// migrations applied to the database the app points at (the local stack, never the hosted project).
//
// Two groups:
//   cancel, hand over and never drawn   nothing is drawn, so every row is cleaned up like every other signed-in spec.
//   "complete" (opt-in)                 really draws, and a drawn exchange can never be deleted (assignments are immutable), so what it
//                                       creates stays behind. WHY opt-in, like the draw spec: E2E_ALLOW_DRAW=1 npm run e2e.
// Runs in the single-worker "signed-in" project, all three widths in turn.

const NOT_AVAILABLE = "This exchange isn't available to you";
const seed = people();

async function signedIn(browser: Browser, viewport: { width: number; height: number }, person: Person, next: string) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await signInThroughVerify(context, page, person.email, { next });
  return { context, page };
}

async function slice15Applied(): Promise<boolean> {
  const probe = await adminClient().rpc("get_hand_over_candidates", { p_exchange: "00000000-0000-4000-8000-000000000000" });
  return probe.error?.code !== "PGRST202";
}

// The gift day has ended in the organiser's zone, so the exchange is "event passed". WHY join_by_at moves with it: the table keeps the join-by
// before the gift day (exchanges_join_before_gift_day).
async function passGiftDay(exchangeId: string) {
  const { error } = await adminClient()
    .from("exchanges")
    .update({ join_by_at: new Date(Date.now() - 3 * 86_400_000).toISOString(), gift_day: ymdIn(-1) })
    .eq("id", exchangeId);
  if (error) throw new Error(`passGiftDay failed: ${error.message}`);
}

for (const { name: width, viewport } of VIEWPORTS) {
  test.describe(width, () => {
    test.use({ viewport });

    test.describe("Cancel, hand over and never drawn (needs the slice 15 migrations)", () => {
      test.beforeAll(async () => {
        const status = await exchangesDbStatus();
        test.skip(!status.ready, status.ready ? "" : status.reason);
        test.skip(!(await slice15Applied()), "The slice 15 migrations are not applied to the Supabase project the app points at.");
      });

      test.afterEach(async () => {
        await seed.cleanup();
      });

      test("the organiser cancels before the draw: the sheet, the toast, the Past row, and the cancelled page for a member and the organiser", async ({ browser }) => {
        test.setTimeout(150_000);
        const ngozi = await seed.newPerson("Ngozi");
        const ife = await seed.newPerson("Ife");
        const exchange = await seedExchange(ngozi, "Winter Swap");
        await addMember(exchange.id, ife);

        const host = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}`);
        try {
          const page = host.page;
          await page.getByRole("button", { name: "Cancel exchange…" }).click();
          const sheet = page.getByRole("alertdialog", { name: "Cancel Winter Swap?" });
          await expect(sheet).toBeVisible();
          // Board Org-Cancel-default: the before-the-draw body, and the hand-over alternative because Ife takes part.
          await expect(sheet.getByText("Everyone is told by email. Wishlists stay with their owners. This can't be undone.")).toBeVisible();
          await expect(sheet.getByRole("button", { name: "Hand over organising instead" })).toBeVisible();
          // Keep closes the sheet and changes nothing.
          await sheet.getByRole("button", { name: "Keep exchange" }).click();
          await expect(sheet).toBeHidden();

          await page.getByRole("button", { name: "Cancel exchange…" }).click();
          await page.getByRole("alertdialog", { name: "Cancel Winter Swap?" }).getByRole("button", { name: "Cancel exchange", exact: true }).click();
          await page.waitForURL(/\/exchanges$/);
          // Board Org-Cancel-done.
          await expect(page.getByText("Winter Swap is cancelled. Everyone was told.")).toBeVisible();
          await expect(page.getByRole("link", { name: /Winter Swap/ })).toHaveCount(0);

          // Past: "Cancelled by {First}." (Q5), and no reason sentence.
          await page.goto("/exchanges?view=past");
          await expect(page.getByRole("link", { name: /Winter Swap/ })).toContainText("Cancelled by Ngozi.");
          await expect(page.getByText(/Not enough people joined/)).toHaveCount(0);

          // The organiser sees the same page as a member (OC-3).
          await page.goto(`/exchanges/${exchange.id}`);
          await expect(page.getByRole("heading", { name: "Winter Swap was cancelled" })).toBeVisible();
          await expect(page.getByText("Ngozi cancelled it, and everyone in it was told. Your wishlist is still yours to use.")).toBeVisible();
          await expect(page.getByRole("link", { name: "Back to Home" })).toBeVisible();
          await expect(page.getByText(/Organiser tools|Hand over organising/)).toHaveCount(0);
        } finally {
          await host.context.close();
        }

        const member = await signedIn(browser, viewport, ife, `/exchanges/${exchange.id}`);
        try {
          await expect(member.page.getByRole("heading", { name: "Winter Swap was cancelled" })).toBeVisible();
          await expect(member.page.getByText("Ngozi cancelled it, and everyone in it was told. Your wishlist is still yours to use.")).toBeVisible();
          // Cancel never writes an Activity event (Q7): the member's Activity names nothing about it.
          await member.page.goto("/activity");
          await expect(member.page.getByText(/cancel/i)).toHaveCount(0);
          // An outsider gets the same answer as a missing exchange.
        } finally {
          await member.context.close();
        }

        const outsider = await seed.newPerson("Tobi");
        const stranger = await signedIn(browser, viewport, outsider, `/exchanges/${exchange.id}`);
        try {
          await expect(stranger.page.getByRole("heading", { name: NOT_AVAILABLE })).toBeVisible();
          await expect(stranger.page.getByText("Winter Swap")).toHaveCount(0);
        } finally {
          await stranger.context.close();
        }
      });

      test("cancelling when nobody else joined says there is nobody to tell and offers no hand-over", async ({ browser }) => {
        test.setTimeout(120_000);
        const ngozi = await seed.newPerson("Ngozi");
        const exchange = await seedExchange(ngozi, "Solo Swap");
        const host = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}`);
        try {
          const page = host.page;
          await expect(page.getByRole("button", { name: /Hand over organising/ })).toHaveCount(0);
          await page.getByRole("button", { name: "Cancel exchange…" }).click();
          const sheet = page.getByRole("alertdialog", { name: "Cancel Solo Swap?" });
          await expect(sheet.getByText("Nobody else has joined, so there's nobody to tell. This can't be undone.")).toBeVisible();
          await expect(sheet.getByRole("button", { name: "Hand over organising instead" })).toHaveCount(0);
          await sheet.getByRole("button", { name: "Cancel exchange", exact: true }).click();
          await page.waitForURL(/\/exchanges$/);
          await expect(page.getByText("Solo Swap is cancelled.")).toBeVisible();
        } finally {
          await host.context.close();
        }
      });

      test("an organiser who takes part hands over: names only in the picker, both steps, the toast, and the roles swap", async ({ browser }) => {
        test.setTimeout(180_000);
        const ngozi = await seed.newPerson("Ngozi");
        const ife = await seed.newPerson("Ife");
        const emeka = await seed.newPerson("Emeka");
        const exchange = await seedExchange(ngozi, "Handover Swap");
        await addMember(exchange.id, ife);
        await addMember(exchange.id, emeka);

        const host = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}`);
        try {
          const page = host.page;
          await page.getByRole("button", { name: /Hand over organising/ }).click();
          const picker = page.getByRole("dialog", { name: "Who takes over?" });
          await expect(picker).toBeVisible();
          await expect(picker.getByText("They take over straight away and can pass it on. Your approval setting, exclusions and dates carry over.")).toBeVisible();
          await expect(picker.getByText("They won't see who got whom either.")).toBeVisible();
          // Owner C1: names only. No address of anyone sits in the picker.
          expect(await picker.textContent()).not.toContain("@");
          await expect(picker.getByRole("radio")).toHaveCount(2);
          const choose = picker.getByRole("button", { name: "Choose someone" });
          await expect(choose).toBeDisabled();
          await picker.getByRole("radio", { name: "Ife" }).check();
          await expect(choose).toBeEnabled();
          await choose.click();

          const confirm = page.getByRole("dialog", { name: "Make Ife the organiser of Handover Swap?" });
          await expect(confirm).toBeVisible();
          await expect(confirm.getByText("It happens straight away. Ife can't decline, but can pass it on. You stay in the exchange and keep your person.")).toBeVisible();
          await expect(confirm.getByText("Ife gets no access to the draw. Nobody can see who got whom.")).toBeVisible();
          // Back returns to the picker.
          await confirm.getByRole("button", { name: "Back" }).click();
          await expect(page.getByRole("dialog", { name: "Who takes over?" })).toBeVisible();
          await page.getByRole("dialog", { name: "Who takes over?" }).getByRole("button", { name: "Choose someone" }).click();
          await page.getByRole("dialog", { name: "Make Ife the organiser of Handover Swap?" }).getByRole("button", { name: "Make Ife the organiser" }).click();

          // Board Org-Hand-done: stays on the page, now a member's view with Leave, and the toast.
          await expect(page.getByText("Ife is now the organiser. Everyone was told.")).toBeVisible();
          await expect(page.getByText("Organised by Ife")).toBeVisible();
          await expect(page.getByRole("button", { name: "Leave exchange…" })).toBeVisible();
          await expect(page.getByText("Organiser tools")).toHaveCount(0);
        } finally {
          await host.context.close();
        }

        // The new organiser has the tools, Participants, and can pass it on; the Activity row names who.
        const next = await signedIn(browser, viewport, ife, `/exchanges/${exchange.id}`);
        try {
          await expect(next.page.getByRole("heading", { name: "Organiser tools" })).toBeVisible();
          await expect(next.page.getByRole("button", { name: "Leave exchange…" })).toHaveCount(0);
          await next.page.goto("/activity");
          await expect(next.page.getByText("You're now the organiser of Handover Swap.")).toBeVisible();
        } finally {
          await next.context.close();
        }
        const old = await signedIn(browser, viewport, emeka, "/activity");
        try {
          await expect(old.page.getByText("Ife is now the organiser of Handover Swap.")).toBeVisible();
        } finally {
          await old.context.close();
        }
      });

      test("an organiser who only organises hands over and leaves: the confirm says so, they land on Exchanges, and the exchange is gone for them", async ({ browser }) => {
        test.setTimeout(150_000);
        const ngozi = await seed.newPerson("Ngozi");
        const ife = await seed.newPerson("Ife");
        const exchange = await seedExchange(ngozi, "Booker Swap", { takingPart: false });
        await addMember(exchange.id, ife);

        const host = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}`);
        try {
          const page = host.page;
          await page.getByRole("button", { name: /Hand over organising/ }).click();
          await page.getByRole("dialog", { name: "Who takes over?" }).getByRole("radio", { name: "Ife" }).check();
          await page.getByRole("dialog", { name: "Who takes over?" }).getByRole("button", { name: "Choose someone" }).click();
          const confirm = page.getByRole("dialog", { name: "Make Ife the organiser of Booker Swap?" });
          await expect(confirm.getByText("You're not taking part, so you'll leave Booker Swap. Ife will be the organiser straight away and can pass it on.")).toBeVisible();
          await confirm.getByRole("button", { name: "Make Ife the organiser" }).click();
          await page.waitForURL(/\/exchanges$/);
          await expect(page.getByText("Ife is now the organiser of Booker Swap. You've left it.")).toBeVisible();
          await page.goto(`/exchanges/${exchange.id}`);
          await expect(page.getByRole("heading", { name: NOT_AVAILABLE })).toBeVisible();
        } finally {
          await host.context.close();
        }
      });

      test("the gift day passed and names were never drawn: the organiser can set a new date or cancel, and a member waits", async ({ browser }) => {
        test.setTimeout(150_000);
        const ngozi = await seed.newPerson("Ngozi");
        const ife = await seed.newPerson("Ife");
        const exchange = await seedExchange(ngozi, "Late Swap");
        await addMember(exchange.id, ife);
        await passGiftDay(exchange.id);

        const host = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}`);
        try {
          const page = host.page;
          await expect(page.getByRole("heading", { name: "The event date has passed and names were never drawn." })).toBeVisible();
          await expect(page.getByRole("link", { name: "Set a new event date" })).toHaveAttribute("href", `/exchanges/${exchange.id}/edit`);
          await expect(page.getByRole("button", { name: "Cancel exchange…" })).toBeVisible();
          // Names were never drawn, so there is nothing to mark complete and no Draw names row.
          await expect(page.getByRole("button", { name: /Mark as complete/ })).toHaveCount(0);
          await expect(page.getByRole("button", { name: /Draw names now/ })).toHaveCount(0);
        } finally {
          await host.context.close();
        }

        const member = await signedIn(browser, viewport, ife, `/exchanges/${exchange.id}`);
        try {
          await expect(member.page.getByText("Waiting for Ngozi to set new dates.")).toBeVisible();
          await expect(member.page.getByRole("button", { name: /Mark as complete|Cancel exchange/ })).toHaveCount(0);
        } finally {
          await member.context.close();
        }
      });
    });

    test.describe("Mark as complete (opt-in: leaves drawn exchanges behind)", () => {
      test.beforeAll(async () => {
        test.skip(process.env.E2E_ALLOW_DRAW !== "1", "Drawing leaves undeletable rows. Set E2E_ALLOW_DRAW=1 to run.");
        const status = await exchangesDbStatus();
        test.skip(!status.ready, status.ready ? "" : status.reason);
        test.skip(!(await slice15Applied()), "The slice 15 migrations are not applied to the Supabase project the app points at.");
      });

      test.afterEach(async () => {
        await seed.cleanup();
      });

      test("after the gift day the organiser marks it complete; everyone then sees the Finished page, with no person and no Leave", async ({ browser }) => {
        test.setTimeout(240_000);
        const ngozi = await seed.newPerson("Ngozi");
        const exchange = await seedExchange(ngozi, "Finish Swap");
        const joined: Person[] = [];
        for (const first of ["Ife", "Emeka"]) {
          const person = await seed.newPerson(first);
          await addMember(exchange.id, person);
          joined.push(person);
        }

        const host = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}`);
        try {
          const page = host.page;
          await page.getByRole("button", { name: /Draw names now/ }).click();
          const draw = page.getByRole("dialog", { name: "Draw names for Finish Swap?" });
          await draw.getByRole("button", { name: "Draw names" }).click();
          await page.waitForURL(/\/exchanges\/[^/]+\/drawn$/);

          await passGiftDay(exchange.id);
          await page.goto(`/exchanges/${exchange.id}`);
          // Board Exchange-Detail-ocomplete: the card, and Cancel is still offered.
          await expect(page.getByRole("heading", { name: /Gifts were exchanged on / })).toBeVisible();
          await expect(page.getByText(/Mark it as complete to wrap things up\. If you don't, it closes by itself on /)).toBeVisible();
          await expect(page.getByRole("button", { name: "Cancel exchange…" })).toBeVisible();
          await page.getByRole("button", { name: "Mark as complete…" }).click();
          const sheet = page.getByRole("dialog", { name: "Mark Finish Swap as complete?" });
          await expect(sheet.getByText(/After this, nothing can be edited, cancelled, left or fixed, and got-it marks freeze\./)).toBeVisible();
          await sheet.getByRole("button", { name: "Not yet" }).click();
          await expect(sheet).toBeHidden();
          await page.getByRole("button", { name: "Mark as complete…" }).click();
          await page.getByRole("dialog", { name: "Mark Finish Swap as complete?" }).getByRole("button", { name: "Mark as complete" }).click();

          // Board Org-Complete-done.
          await expect(page.getByText("Finish Swap is complete.")).toBeVisible();
          await expect(page.getByRole("heading", { name: "Finished" })).toBeVisible();
          await expect(page.getByText("Everyone was told it's complete. It's now under Past, and nothing here can change.")).toBeVisible();
          await expect(page.getByRole("button", { name: /Cancel exchange|Hand over organising|Mark as complete/ })).toHaveCount(0);
          // Owner Q3: no "You bought for" row.
          await expect(page.getByText(/You bought for|You're buying for/)).toHaveCount(0);
          await expect(page.getByRole("link", { name: "See all" })).toHaveCount(0);
          await expect(page.getByRole("link", { name: "Start another exchange" })).toBeVisible();

          // It is under Past now.
          await page.goto("/exchanges?view=past");
          await expect(page.getByRole("link", { name: /Finish Swap/ })).toContainText("Complete.");
        } finally {
          await host.context.close();
        }

        const member = await signedIn(browser, viewport, joined[0] as Person, `/exchanges/${exchange.id}`);
        try {
          await expect(member.page.getByText(/Complete\. Gifts were exchanged on /)).toBeVisible();
          await expect(member.page.getByText("There's nothing left to do here. Your wishlist is still yours to use.")).toBeVisible();
          await expect(member.page.getByRole("button", { name: /Leave exchange/ })).toHaveCount(0);
          await expect(member.page.getByText(/You bought for|You're buying for/)).toHaveCount(0);
        } finally {
          await member.context.close();
        }
      });

      // T1-1 (progress item 146): a giver waiting on a repair after the gift day belongs on the drawn page, not the never-drawn block.
      test("drawn, past the gift day, a member waiting on a repair sees the drawn page and not the never-drawn block", async ({ browser }) => {
        test.setTimeout(240_000);
        const ngozi = await seed.newPerson("Ngozi");
        const exchange = await seedExchange(ngozi, "Waiting Swap");
        const joined: Person[] = [];
        for (const first of ["Ife", "Emeka", "Tolu"]) {
          const person = await seed.newPerson(first);
          await addMember(exchange.id, person);
          joined.push(person);
        }
        const [ife, emeka, tolu] = joined;
        if (!ife || !emeka || !tolu) throw new Error("seed");

        const host = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}`);
        try {
          await host.page.getByRole("button", { name: /Draw names now/ }).click();
          await host.page.getByRole("dialog", { name: "Draw names for Waiting Swap?" }).getByRole("button", { name: "Draw names" }).click();
          await host.page.waitForURL(/\/exchanges\/[^/]+\/drawn$/);
        } finally {
          await host.context.close();
        }

        const leaver = await signedIn(browser, viewport, tolu, `/exchanges/${exchange.id}`);
        try {
          await leaver.page.getByRole("button", { name: "Leave exchange…" }).click();
          await leaver.page.getByRole("alertdialog", { name: "Leave Waiting Swap?" }).getByRole("button", { name: "Leave exchange" }).click();
          await leaver.page.waitForURL(/\/exchanges$/);
        } finally {
          await leaver.context.close();
        }

        await passGiftDay(exchange.id);

        // Someone was buying for Tolu and has no person now (Emeka or Ife or Ngozi, depending on the draw); every one of them still gets the
        // drawn page's "Gifts were exchanged on" heading, never the never-drawn block. WHY not the waiting row: it only shows with a list attached.
        for (const person of [ngozi, ife, emeka]) {
          const session = await signedIn(browser, viewport, person, `/exchanges/${exchange.id}`);
          try {
            await expect(session.page.getByText(/Waiting for .* to set new dates\./)).toHaveCount(0);
            await expect(session.page.getByText("The event date has passed and names were never drawn.")).toHaveCount(0);
            await expect(session.page.getByRole("heading", { name: /Gifts were exchanged on / })).toBeVisible();
          } finally {
            await session.context.close();
          }
        }
      });
    });
  });
}

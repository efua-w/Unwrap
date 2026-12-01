import { expect, test, type Browser, type Page } from "@playwright/test";
import { adminClient, exchangesDbStatus, signInThroughVerify } from "./fixtures/auth";
import { addMember, people, seedExchange, type Person } from "./fixtures/exchange-seed";
import { VIEWPORTS } from "./viewports";

// Slice 14, signed in (GC-017 Leave exchange, GCO-011 the blind repairs, GCO-007 Remove after the draw, GC-013/GC-014 the changed
// person). NEEDS the slice 14 migrations (leave_and_repairs) applied to the project the app points at.
//
// Two groups:
//   "before the draw"  a participant leaves before names are drawn: the sheet, the toast, the organiser's page without Leave.
//                      Nothing is drawn, so every row is cleaned up like every other signed-in spec.
//   "after the draw"   really draws, and a drawn exchange can never be deleted (assignments are immutable), so what it creates stays
//                      behind. WHY opt-in, like the draw spec: E2E_ALLOW_DRAW=1 npm run e2e. CI does not set it.
// Runs in the single-worker "signed-in" project, all three widths in turn.

const NOT_AVAILABLE = "This exchange isn't available to you";
const seed = people();

async function signedIn(browser: Browser, viewport: { width: number; height: number }, person: Person, next: string) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await signInThroughVerify(context, page, person.email, { next });
  return { context, page };
}

async function drawFromTheSheet(page: Page, exchangeName: string) {
  await page.getByRole("button", { name: /Draw names now/ }).click();
  const sheet = page.getByRole("dialog", { name: `Draw names for ${exchangeName}?` });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Draw names" }).click();
  await page.waitForURL(/\/exchanges\/[^/]+\/drawn$/);
}

async function slice14Applied(): Promise<boolean> {
  const probe = await adminClient().rpc("get_repair_status", { p_exchange: "00000000-0000-4000-8000-000000000000" });
  return probe.error?.code !== "PGRST202";
}

for (const { name: width, viewport } of VIEWPORTS) {
  test.describe(width, () => {
    test.use({ viewport });

    test.describe("Leave exchange before the draw (needs the leave_and_repairs migration)", () => {
      test.beforeAll(async () => {
        const status = await exchangesDbStatus();
        test.skip(!status.ready, status.ready ? "" : status.reason);
        test.skip(!(await slice14Applied()), "The slice 14 migrations are not applied to the Supabase project the app points at.");
      });

      test.afterEach(async () => {
        await seed.cleanup();
      });

      test("a participant leaves from the sheet and lands on Exchanges with the toast; the exchange is then not available", async ({ browser }) => {
        test.setTimeout(120_000);
        const ngozi = await seed.newPerson("Ngozi");
        const ife = await seed.newPerson("Ife");
        const exchange = await seedExchange(ngozi, "Leave swap");
        await addMember(exchange.id, ife);

        const member = await signedIn(browser, viewport, ife, `/exchanges/${exchange.id}`);
        try {
          const page = member.page;
          await expect(page.getByRole("button", { name: "Leave exchange…" })).toBeVisible();
          await page.getByRole("button", { name: "Leave exchange…" }).click();
          const sheet = page.getByRole("alertdialog", { name: "Leave Leave swap?" });
          await expect(sheet).toBeVisible();
          // Board Exchange-Leave-before-m.
          await expect(sheet.getByText(/Names haven't been drawn yet, so nothing else changes\./)).toBeVisible();
          // Keep closes the sheet and changes nothing.
          await sheet.getByRole("button", { name: "Keep" }).click();
          await expect(sheet).toBeHidden();
          await expect(page.getByRole("button", { name: "Leave exchange…" })).toBeVisible();

          await page.getByRole("button", { name: "Leave exchange…" }).click();
          await page.getByRole("alertdialog", { name: "Leave Leave swap?" }).getByRole("button", { name: "Leave exchange" }).click();
          await page.waitForURL(/\/exchanges$/);
          await expect(page.getByText("You left Leave swap.")).toBeVisible();

          // The former member loses the exchange (GC-029): the same answer as a missing one.
          await page.goto(`/exchanges/${exchange.id}`);
          await expect(page.getByRole("heading", { name: NOT_AVAILABLE })).toBeVisible();
        } finally {
          await member.context.close();
        }
      });

      test("the organiser is never offered Leave, and no Cancel exchange control is on the page", async ({ browser }) => {
        test.setTimeout(90_000);
        const ngozi = await seed.newPerson("Ngozi");
        const exchange = await seedExchange(ngozi, "Organiser stays");
        const host = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}`);
        try {
          await expect(host.page.getByRole("heading", { name: "Organiser stays" })).toBeVisible();
          await expect(host.page.getByRole("button", { name: "Leave exchange…" })).toHaveCount(0);
          await expect(host.page.getByText(/Cancel exchange/)).toHaveCount(0);
        } finally {
          await host.context.close();
        }
      });
    });

    test.describe("Leaving after the draw and the blind repairs (opt-in: leaves drawn exchanges behind)", () => {
      test.beforeAll(async () => {
        test.skip(process.env.E2E_ALLOW_DRAW !== "1", "Drawing leaves undeletable rows. Set E2E_ALLOW_DRAW=1 to run.");
        const status = await exchangesDbStatus();
        test.skip(!status.ready, status.ready ? "" : status.reason);
        test.skip(!(await slice14Applied()), "The slice 14 migrations are not applied to the Supabase project the app points at.");
      });

      test.afterEach(async () => {
        await seed.cleanup();
      });

      test("a participant leaves after the draw, the organiser sees a repair block with no names, and confirming resolves it", async ({ browser }) => {
        test.setTimeout(240_000);
        const ngozi = await seed.newPerson("Ngozi");
        const exchange = await seedExchange(ngozi, "Repair swap");
        const joined: Person[] = [];
        for (const first of ["Ife", "Emeka", "Tolu"]) {
          const person = await seed.newPerson(first);
          await addMember(exchange.id, person);
          joined.push(person);
        }
        const leaver = joined[2];
        if (!leaver) throw new Error("seed");

        const host = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}`);
        try {
          await drawFromTheSheet(host.page, "Repair swap");

          // The participant leaves with the after-draw sheet (board Exchange-Leave-drawn-m).
          const member = await signedIn(browser, viewport, leaver, `/exchanges/${exchange.id}`);
          try {
            await member.page.getByRole("button", { name: "Leave exchange…" }).click();
            const sheet = member.page.getByRole("alertdialog", { name: "Leave Repair swap?" });
            await expect(sheet.getByText(/Names are already drawn\./)).toBeVisible();
            await sheet.getByRole("button", { name: "Leave exchange" }).click();
            await member.page.waitForURL(/\/exchanges$/);
            await expect(member.page.getByText("You left Repair swap.")).toBeVisible();
          } finally {
            await member.context.close();
          }

          // The organiser's page now carries the repair block. Which one depends on how the draw paired people, so either.
          await host.page.goto(`/exchanges/${exchange.id}`);
          const block = host.page.getByRole("heading", { name: /Tolu left\./ });
          await expect(block).toBeVisible();
          const html = await host.page.content();
          for (const first of ["Ife", "Emeka"]) {
            // The organiser is told who left, never who gives to whom: no other first name sits beside "left".
            expect(html).not.toMatch(new RegExp(`${first}[^<]{0,40}(was buying|drew|gives)`));
          }
          await expect(host.page.getByText(/Cancel exchange/)).toHaveCount(0);

          const fix = host.page.getByRole("button", { name: "Fix the pairs…" });
          const redraw = host.page.getByRole("button", { name: "Draw all names again…" });
          if (await fix.isVisible()) {
            await fix.click();
            const confirm = host.page.getByRole("dialog", { name: "Fix the pairs for Repair swap?" });
            await expect(confirm.getByText("You won't see any names. Only the person affected is told.")).toBeVisible();
            await confirm.getByRole("button", { name: "Fix the pairs" }).click();
            await expect(host.page.getByText("Pairs fixed. Only the person affected was told.")).toBeVisible();
            await expect(block).toBeHidden();
          } else {
            await expect(redraw).toBeVisible();
            await redraw.click();
            const confirm = host.page.getByRole("dialog", { name: "Draw all names again for Repair swap?" });
            await expect(confirm.getByText("Some people may get the same person.")).toBeVisible();
            await confirm.getByRole("button", { name: "Draw all names again" }).click();
            await host.page.waitForURL(/\/drawn\?again=1$/);
            await expect(host.page.getByRole("heading", { name: "Names are drawn again" })).toBeVisible();
          }
        } finally {
          await host.context.close();
        }
      });
    });
  });
}

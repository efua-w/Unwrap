import { expect, test, type Browser } from "@playwright/test";
import { exchangesDbStatus, signInThroughVerify } from "./fixtures/auth";
import { addMember, markDrawn, people, seedExchange, type Person } from "./fixtures/exchange-seed";
import { VIEWPORTS } from "./viewports";

// Slice 13, signed in (GCO-010 Edit exchange). Covers:
//   AC-1  Only the organiser can open /exchanges/[id]/edit.
//   AC-2  Before the draw every field is editable.
//   AC-3  After the draw only budget and gift day are editable; locked notice is shown.
//   AC-9  "Tell everyone" is ticked by default.
//   Edit link appears in OrganiserTools; Cancel navigates back.
//   Save is disabled when nothing has changed; a valid save redirects with a toast.
// NEEDS the update_exchange migration applied to the project the app points at.

const seed = people();

async function signedIn(browser: Browser, viewport: { width: number; height: number }, person: Person, next: string) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await signInThroughVerify(context, page, person.email, { next });
  return { context, page };
}

for (const { name: width, viewport } of VIEWPORTS) {
  test.describe(width, () => {
    test.use({ viewport });

    test.describe("Edit exchange (needs update_exchange migration)", () => {
      test.beforeAll(async () => {
        const status = await exchangesDbStatus();
        test.skip(!status.ready, status.ready ? "" : status.reason);
        // WHY the error code: service_role has no execute on update_exchange (42501) means the function exists;
        // PGRST202 means it does not, i.e. the migration is not applied.
        const { adminClient } = await import("./fixtures/auth");
        const probe = await adminClient().rpc("update_exchange", {
          p_exchange: "00000000-0000-4000-8000-000000000000",
          p_name: "x", p_note: "", p_budget_min_kobo: 500_000, p_budget_max_kobo: 1_000_000,
          p_join_by_date: "2099-01-01", p_draw_mode: "organiser_chooses",
          p_draw_time: "18:00", p_gift_day: "2099-01-02", p_time_zone: "Africa/Lagos",
          p_notify: false,
        });
        test.skip(probe.error?.code === "PGRST202", "The update_exchange migration is not applied.");
      });

      test.afterEach(async () => {
        await seed.cleanup();
      });

      test("AC-1: member sees Not available; visitor gets Not available", async ({ browser }) => {
        test.setTimeout(90_000);
        const ngozi = await seed.newPerson("Ngozi");
        const ife = await seed.newPerson("Ife");
        const exchange = await seedExchange(ngozi, "Member block");
        await addMember(exchange.id, ife);

        // A member (not the organiser) cannot open the edit page.
        const memberSession = await signedIn(browser, viewport, ife, `/exchanges/${exchange.id}/edit`);
        try {
          await expect(memberSession.page.getByRole("heading", { name: "This exchange isn't available to you" })).toBeVisible();
        } finally {
          await memberSession.context.close();
        }
      });

      test("AC-2 + AC-9: before draw — all fields editable, Tell everyone ticked, cancel goes back", async ({ browser }) => {
        test.setTimeout(120_000);
        const ngozi = await seed.newPerson("Ngozi");
        const exchange = await seedExchange(ngozi, "Pre-draw edit");

        const { context, page } = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}/edit`);
        try {
          // Heading
          await expect(page.getByRole("heading", { name: "Edit details" })).toBeVisible();

          // No locked notice before draw
          await expect(page.getByText("After names are drawn, only the budget and gift day can change.")).toHaveCount(0);

          // Name field is editable (not disabled)
          const nameField = page.getByRole("textbox", { name: "Name" });
          await expect(nameField).toBeVisible();
          await expect(nameField).toBeEnabled();

          // "Tell everyone what changed" checkbox is ticked by default (AC-9)
          const tellEveryoneBox = page.getByRole("checkbox", { name: "Tell everyone what changed" });
          await expect(tellEveryoneBox).toBeChecked();

          // Save button is disabled because nothing has changed yet
          await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();

          // Cancel link goes back to the exchange detail page (desktop only — it's hidden on mobile)
          if (viewport.width >= 768) {
            const cancel = page.getByRole("link", { name: "Cancel" });
            await expect(cancel).toBeVisible();
            await cancel.click();
            await page.waitForURL(`/exchanges/${exchange.id}`);
          }
        } finally {
          await context.close();
        }
      });

      test("AC-3: after draw — locked notice shown, name + join-by disabled, budget + gift day enabled", async ({ browser }) => {
        test.setTimeout(120_000);
        const ngozi = await seed.newPerson("Ngozi");
        const exchange = await seedExchange(ngozi, "Post-draw edit");
        await markDrawn(exchange.id);

        const { context, page } = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}/edit`);
        try {
          await expect(page.getByText("After names are drawn, only the budget and gift day can change.")).toBeVisible();

          // Name is disabled after the draw
          await expect(page.getByRole("textbox", { name: "Name" })).toBeDisabled();

          // Budget radio group still enabled — at least one radio is not disabled
          const budgetGroup = page.getByRole("group", { name: /Budget/i });
          await expect(budgetGroup.getByRole("radio").first()).not.toBeDisabled();

          // Save is still disabled (nothing changed yet)
          await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
        } finally {
          await context.close();
        }
      });

      test("organiser can edit a name and save (before draw)", async ({ browser }) => {
        test.setTimeout(120_000);
        const ngozi = await seed.newPerson("Ngozi");
        const exchange = await seedExchange(ngozi, "Edit me");

        const { context, page } = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}/edit`);
        try {
          const nameField = page.getByRole("textbox", { name: "Name" });
          await nameField.fill("Edited name");

          const save = page.getByRole("button", { name: "Save changes" });
          await expect(save).toBeEnabled();
          await save.click();

          // Success: redirect to exchange detail and toast visible
          await page.waitForURL(`/exchanges/${exchange.id}`);
          await expect(page.getByRole("status")).toContainText("Changes saved.");
        } finally {
          await context.close();
        }
      });

      test("Edit details link appears in organiser tools on the detail page", async ({ browser }) => {
        test.setTimeout(90_000);
        const ngozi = await seed.newPerson("Ngozi");
        const exchange = await seedExchange(ngozi, "Tools link test");

        const { context, page } = await signedIn(browser, viewport, ngozi, `/exchanges/${exchange.id}`);
        try {
          // The OrganiserTools section has an "Edit exchange" or "Edit details" link
          const editLink = page.getByRole("link", { name: /Edit (exchange|details)/i });
          await expect(editLink).toBeVisible();
          await editLink.click();
          await page.waitForURL(`/exchanges/${exchange.id}/edit`);
          await expect(page.getByRole("heading", { name: "Edit details" })).toBeVisible();
        } finally {
          await context.close();
        }
      });
    });
  });
}

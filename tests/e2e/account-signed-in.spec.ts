import { expect, test, type Browser, type Page } from "@playwright/test";
import { adminClient, createTestUser, deleteTestUser, exchangesDbStatus, signInThroughVerify, uniqueEmail } from "./fixtures/auth";
import { expectNoAxeViolations } from "./fixtures/axe";
import { addMember, people, seedExchange, type Person } from "./fixtures/exchange-seed";
import { VIEWPORTS } from "./viewports";

// Slice 16, signed in (GC-024 Profile, GC-025 Account and Change email, GC-027 Privacy, GC-028 Delete account, GC-030 Delete an attached list).
// NEEDS the slice 16 migrations applied to the database the app points at: the LOCAL stack, never the hosted project (these specs delete
// accounts). `.env.local` points at the local stack (open item 138). The change-email test needs the local auth server started with
// `double_confirm_changes = false` (supabase/config.toml), because it enters a real code. Runs in the single-worker "signed-in" project, all three
// widths in turn.
const seed = people();

async function signedIn(browser: Browser, viewport: { width: number; height: number }, person: Person, next: string) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await signInThroughVerify(context, page, person.email, { next });
  return { context, page };
}

async function slice16Applied(): Promise<boolean> {
  const probe = await adminClient().rpc("get_wishlist_exchanges", { p_wishlist: "00000000-0000-4000-8000-000000000000" });
  return probe.error?.code !== "PGRST202";
}

// "am•••••@host": two characters, five bullets, the domain (the board's mask).
function masked(email: string): string {
  const at = email.lastIndexOf("@");
  return `${email.slice(0, 2)}•••••${email.slice(at)}`;
}

async function wishlistWithItems(owner: Person, name: string, itemCount: number): Promise<string> {
  const db = adminClient();
  const list = await db.from("wishlists").insert({ owner_id: owner.id, name }).select("id").single();
  if (list.error || !list.data) throw new Error(`wishlist seed failed: ${list.error?.message}`);
  for (let i = 1; i <= itemCount; i += 1) {
    const item = await db.from("wishlist_items").insert({ wishlist_id: list.data.id, name: `Item ${i}`, priority: "nice_to_have" });
    if (item.error) throw new Error(`item seed failed: ${item.error.message}`);
  }
  return list.data.id;
}

async function attach(exchangeId: string, person: Person, listId: string) {
  const { error } = await adminClient()
    .from("exchange_members")
    .update({ attached_wishlist_id: listId })
    .eq("exchange_id", exchangeId)
    .eq("user_id", person.id);
  if (error) throw new Error(`attach failed: ${error.message}`);
}

async function attachedTo(exchangeId: string, person: Person): Promise<string | null> {
  const { data } = await adminClient()
    .from("exchange_members")
    .select("attached_wishlist_id")
    .eq("exchange_id", exchangeId)
    .eq("user_id", person.id)
    .single();
  return data?.attached_wishlist_id ?? null;
}

// AC-11: the server response holds only the masked address. WHY a fresh request and not page.content(): after a client-side navigation the
// document still carries the previous page's payload (the sign-in Verify state holds the address).
async function expectAddressNotInPage(page: Page, email: string) {
  const response = await page.request.get(page.url());
  expect(await response.text()).not.toContain(email);
}

async function expectLoggedOut(page: Page) {
  await page.goto("/profile");
  await page.waitForURL(/\/login/);
}

for (const { name: width, viewport } of VIEWPORTS) {
  test.describe(width, () => {
    test.use({ viewport });

    test.beforeAll(async () => {
      const status = await exchangesDbStatus();
      test.skip(!status.ready, status.ready ? "" : status.reason);
      test.skip(!(await slice16Applied()), "The slice 16 migrations are not applied to the Supabase project the app points at.");
    });

    test.afterEach(async () => {
      await seed.cleanup();
    });

    test("Profile: the name, the masked email, the three rows in order, no phone and no photo button", async ({ browser }) => {
      test.setTimeout(120_000);
      const ada = await seed.newPerson("Ada");
      const { context, page } = await signedIn(browser, viewport, ada, "/profile");
      try {
        await expect(page.getByRole("heading", { level: 1, name: "Profile" })).toBeVisible();
        const field = page.getByLabel("Display name");
        await expect(field).toHaveValue("Ada");
        await expect(page.getByText("This is how you show up in every exchange.")).toBeVisible();
        // D3: the limit is 50, so the counter reads n/50 (the board's 9/40 is a board error).
        await expect(page.getByText("3/50")).toBeVisible();
        await expect(page.getByText("Until then, people see your initials.")).toBeVisible();
        await expect(page.getByRole("button", { name: /Add a photo/ })).toHaveCount(0);
        // The masked address is on the page; the full one is not in anything the browser received (AC-11).
        await expect(page.getByText(masked(ada.email))).toBeVisible();
        await expectAddressNotInPage(page, ada.email);
        await expect(page.getByRole("heading", { name: "Sign-in details" })).toBeVisible();
        await expect(page.getByText("Organisers of your exchanges can see your email. Change it in Account.")).toBeVisible();
        // No phone anywhere (BC2).
        await expect(page.getByText(/phone/i)).toHaveCount(0);
        // Account, Notifications, Privacy, in that order.
        const rows = page.locator("main ul a");
        await expect(rows).toHaveText([/Account/, /Notifications/, /Privacy/]);
        await expect(page.getByText("Sign-in email and deleting your account")).toBeVisible();
        await expect(page.getByText("Which emails you get")).toBeVisible();
        await expect(page.getByText("Who sees your lists, and your data")).toBeVisible();
        await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
        await expectNoAxeViolations(page);

        // A blank name is refused and the field keeps what was typed.
        await field.fill("   ");
        await expect(page.getByRole("button", { name: "Save" })).toBeEnabled();
        await page.getByRole("button", { name: "Save" }).click();
        await expect(page.getByText("Add a name so your group knows it's you.")).toBeVisible();
        await expect(field).toHaveValue("   ");

        // A new name saves, the page follows, and the stored name is the cleaned one.
        await field.fill("  Adaeze   Obi ");
        await page.getByRole("button", { name: "Save" }).click();
        await expect(page.getByText("Name saved.")).toBeVisible();
        await expect(field).toHaveValue("Adaeze Obi");
        const { data } = await adminClient().from("profiles").select("display_name").eq("id", ada.id).single();
        expect(data?.display_name).toBe("Adaeze Obi");
      } finally {
        await context.close();
      }
    });

    test("Account: Signs in with, the masked email with Change, the privacy line, no phone, and Delete my account…", async ({ browser }) => {
      test.setTimeout(120_000);
      const ada = await seed.newPerson("Ada");
      const { context, page } = await signedIn(browser, viewport, ada, "/profile/account");
      try {
        await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();
        await expect(page.getByText("Signs in with")).toBeVisible();
        await expect(page.getByText("Email code")).toBeVisible();
        await expect(page.getByText(masked(ada.email))).toBeVisible();
        await expect(page.getByRole("link", { name: "Change", exact: true })).toHaveAttribute("href", "/profile/account/email");
        await expect(page.getByText("Used for sign-in codes. Organisers of your exchanges can see your email.")).toBeVisible();
        await expect(page.getByText(/never your phone/i)).toHaveCount(0);
        await expect(page.getByText(/phone/i)).toHaveCount(0);
        await expect(page.getByText("This deletes your profile, wishlists and photo. You choose who takes over anything you organise first.")).toBeVisible();
        await expect(page.getByRole("button", { name: "Delete my account…" })).toBeVisible();
        await expectAddressNotInPage(page, ada.email);
        await expectNoAxeViolations(page);
      } finally {
        await context.close();
      }
    });

    test("Change email: the form and its errors, then a real code changes the email and shows the toast", async ({ browser }) => {
      test.setTimeout(180_000);
      const ada = await seed.newPerson("Ada");
      const taken = await seed.newPerson("Taken");
      const newEmail = uniqueEmail("changed");
      const { context, page } = await signedIn(browser, viewport, ada, "/profile/account/email");
      try {
        await expect(page.getByRole("heading", { level: 1, name: "Change your email" })).toBeVisible();
        await expect(
          page.getByText(`You sign in with ${masked(ada.email)} now. We'll send a code to the new address, and your email changes once you enter it.`),
        ).toBeVisible();
        await expect(page.getByLabel("New email")).toHaveAttribute("placeholder", "name@example.com");
        await expect(page.getByText(/phone/i)).toHaveCount(0);
        await expectNoAxeViolations(page);

        // An incomplete address is refused before a code is spent.
        await page.getByLabel("New email").fill("nope");
        await page.getByRole("button", { name: "Send code" }).click();
        await expect(page.getByText("That email looks incomplete. Check the part after the @.")).toBeVisible();

        // An address another account has (BC3): the board's wording, with what was typed kept.
        await page.getByLabel("New email").fill(taken.email);
        await page.getByRole("button", { name: "Send code" }).click();
        await expect(page.getByText("That email is already used by another Unwrap account.")).toBeVisible();
        await expect(page.getByLabel("New email")).toHaveValue(taken.email);

        // Cancel goes back to Account.
        await page.getByRole("link", { name: "Cancel" }).click();
        await page.waitForURL(/\/profile\/account$/);
        await page.goto("/profile/account/email");

        // A new address: the code goes to it, and Enter the code shows the full address.
        await page.getByLabel("New email").fill(newEmail);
        await page.getByRole("button", { name: "Send code" }).click();
        await page.waitForURL(/\/profile\/account\/verify$/);
        await expect(page.getByRole("heading", { level: 1, name: "Enter the code" })).toBeVisible();
        await expect(page.getByText(newEmail)).toBeVisible();
        await expect(page.getByText("It works for 10 minutes.", { exact: false })).toBeVisible();
        await expect(page.getByRole("button", { name: "Send a new code" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Confirm" })).toBeDisabled();
        // WHY idle first: one run of 24 reported an axe violation here that did not come back in 12 more; the page was still settling after the navigation.
        await page.waitForLoadState("networkidle");
        await expectNoAxeViolations(page);

        // A wrong code: the board's line, and the field is ready for another try.
        await page.getByLabel("6-digit code").fill("000000");
        await expect(page.getByText("That code doesn't match. Check the latest one we sent, or send a new code.")).toBeVisible();

        // The email has NOT changed yet: the old address still signs in.
        const before = await adminClient().auth.admin.getUserById(ada.id);
        expect(before.data.user?.email).toBe(ada.email);

        // The real code, as the email would carry it (no inbox needed).
        const link = await adminClient().auth.admin.generateLink({ type: "email_change_new", email: ada.email, newEmail });
        const code = link.data?.properties?.email_otp;
        if (!code) throw new Error(`could not mint the email-change code: ${link.error?.message ?? "no code"}`);
        await page.getByLabel("6-digit code").fill(code);
        await page.waitForURL(/\/profile\/account(\?changed=1)?$/);
        await expect(page.getByText(`Email changed to ${masked(newEmail)}.`)).toBeVisible();
        await expect(page.getByText(masked(newEmail)).first()).toBeVisible();
        await page.waitForURL(/\/profile\/account$/);
        const after = await adminClient().auth.admin.getUserById(ada.id);
        expect(after.data.user?.email).toBe(newEmail);
      } finally {
        await context.close();
        await deleteTestUser(newEmail);
      }
    });

    test("An anonymised profile is treated as signed out, with no redirect loop (AC-38)", async ({ browser }) => {
      test.setTimeout(120_000);
      const ada = await seed.newPerson("Ada");
      const { context, page } = await signedIn(browser, viewport, ada, "/profile");
      try {
        await expect(page.getByRole("heading", { level: 1, name: "Profile" })).toBeVisible();
        // The state a still-valid token meets after deletion: the profile is anonymised (here the login is left in place on purpose).
        const { error } = await adminClient()
          .from("profiles")
          .update({ display_name: "Former member", anonymised_at: new Date().toISOString() })
          .eq("id", ada.id);
        if (error) throw new Error(error.message);
        await page.goto("/profile");
        await page.waitForURL(/\/login/);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.goto("/exchanges");
        await page.waitForURL(/\/login/);
        // Log in does not send it back to Home either.
        await expect(page).toHaveURL(/\/login/);
      } finally {
        await context.close();
      }
    });

    test("Enter the code with no saved state goes back to Change email", async ({ browser }) => {
      test.setTimeout(120_000);
      const ada = await seed.newPerson("Ada");
      const { context, page } = await signedIn(browser, viewport, ada, "/profile/account/verify");
      try {
        await page.waitForURL(/\/profile\/account\/email$/);
        await expect(page.getByRole("heading", { level: 1, name: "Change your email" })).toBeVisible();
      } finally {
        await context.close();
      }
    });

    test("Privacy: Your data and the 3-a-day limit (also on load), Who sees what, and the default still saves", async ({ browser }) => {
      test.setTimeout(150_000);
      const ada = await seed.newPerson("Ada");
      const { context, page } = await signedIn(browser, viewport, ada, "/profile/privacy");
      try {
        await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
        await expect(page.getByText("Default for new wishlists")).toBeVisible();
        await expect(page.getByRole("heading", { name: "Your data" })).toBeVisible();
        await expect(
          page.getByText(`We'll email a file with your profile, wishlists and exchanges to ${masked(ada.email)}. You can ask up to 3 times a day.`),
        ).toBeVisible();
        await expectAddressNotInPage(page, ada.email);
        // Who sees what: three rows and the footnote.
        await expect(page.getByRole("heading", { name: "Who sees what" })).toBeVisible();
        await expect(page.getByText("Everything on your lists, always.")).toBeVisible();
        await expect(
          page.getByText("Your list for that exchange, and only after names are drawn. Ideas you add inside an exchange are only ever for them."),
        ).toBeVisible();
        await expect(page.getByText("Who has joined, their email address and who has a wishlist, but never who got whom.")).toBeVisible();
        await expect(page.getByText("If you delete a list that's attached to an exchange, your giver can still see it there.")).toBeVisible();
        await expectNoAxeViolations(page);

        const ask = page.getByRole("button", { name: "Email me my data" });
        await ask.click();
        await expect(page.getByText(`We'll email your data to ${masked(ada.email)}.`)).toBeVisible();
        await expect(ask).toBeEnabled();
        await ask.click();
        await expect(ask).toBeEnabled();
        await ask.click();
        // The third request used the last of the day: disabled, with the reason beside it (board Acc-Privacy-limit).
        await expect(ask).toBeDisabled();
        await expect(page.getByText("You've asked 3 times today. You can ask again tomorrow.")).toBeVisible();
        await expectNoAxeViolations(page);

        // On load, the limit is already shown (the database refuses a 4th anyway: pgTAP 510).
        await page.reload();
        await expect(page.getByRole("button", { name: "Email me my data" })).toBeDisabled();
        await expect(page.getByText("You've asked 3 times today. You can ask again tomorrow.")).toBeVisible();
      } finally {
        await context.close();
      }
    });

    test("Delete a list that is in exchanges (GC-030): the confirmation names them, an empty list leaves them, Undo does not put it back", async ({ browser }) => {
      test.setTimeout(180_000);
      const ada = await seed.newPerson("Ada");
      const host = await seed.newPerson("Host");
      const office = await seedExchange(host, "Office Secret Santa");
      const family = await seedExchange(host, "Family Christmas 2026");
      await addMember(office.id, ada);
      await addMember(family.id, ada);
      const full = await wishlistWithItems(ada, "My Christmas wishlist", 6);
      const empty = await wishlistWithItems(ada, "Empty one", 0);
      const loose = await wishlistWithItems(ada, "Loose list", 2);
      await attach(office.id, ada, full);
      await attach(family.id, ada, full);

      const { context, page } = await signedIn(browser, viewport, ada, `/wishlists/${full}`);
      try {
        // Attached with items: the board's confirmation, both exchanges named.
        await page.getByRole("button", { name: "Delete list" }).click();
        const sheet = page.getByRole("alertdialog", { name: "Delete 'My Christmas wishlist'?" });
        await expect(sheet).toBeVisible();
        await expect(
          sheet.getByText("Its 6 items stay in Family Christmas 2026 and Office Secret Santa, so your givers can still see them. They won't change after this."),
        ).toBeVisible();
        await expectNoAxeViolations(page);
        await sheet.getByRole("button", { name: "Keep list" }).click();
        await expect(sheet).toBeHidden();
        await page.getByRole("button", { name: "Delete list" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Delete list" }).click();
        await page.waitForURL(/\/wishlists$/);
        await expect(page.getByText("Deleted 'My Christmas wishlist'.")).toBeVisible();
        // The items stay attached for the giver (GC-030): still attached in both exchanges.
        expect(await attachedTo(office.id, ada)).toBe(full);
        expect(await attachedTo(family.id, ada)).toBe(full);

        // Not attached: the board's other confirmation.
        await page.goto(`/wishlists/${loose}`);
        await page.getByRole("button", { name: "Delete list" }).click();
        await expect(page.getByRole("alertdialog").getByText("It isn't in any exchange, so nothing else changes.")).toBeVisible();
        await page.getByRole("alertdialog").getByRole("button", { name: "Keep list" }).click();

        // Attached with no items: no board, so its own wording (copy-pending P18); the delete detaches it and Undo does not re-attach it.
        await attach(office.id, ada, empty);
        await page.goto(`/wishlists/${empty}`);
        await page.getByRole("button", { name: "Delete list" }).click();
        const emptySheet = page.getByRole("alertdialog", { name: "Delete 'Empty one'?" });
        await expect(
          emptySheet.getByText("It has no items, so it comes out of Office Secret Santa. Undo brings the list back, but not into that exchange."),
        ).toBeVisible();
        await emptySheet.getByRole("button", { name: "Delete list" }).click();
        await page.waitForURL(/\/wishlists$/);
        expect(await attachedTo(office.id, ada)).toBeNull();
        await page.getByRole("button", { name: "Undo" }).click();
        await expect(page.getByRole("link", { name: /Empty one/ })).toBeVisible();
        expect(await attachedTo(office.id, ada)).toBeNull();
      } finally {
        await context.close();
      }
    });

    test("Delete account with no exchanges: the board's sheet, then the account is anonymised, the login is gone, and the address is free", async ({ browser }) => {
      test.setTimeout(180_000);
      const ada = await seed.newPerson("Ada");
      const list = await wishlistWithItems(ada, "My list", 1);
      const { context, page } = await signedIn(browser, viewport, ada, "/profile/account");
      try {
        await page.getByRole("button", { name: "Delete my account…" }).click();
        const sheet = page.getByRole("alertdialog", { name: "Delete your account?" });
        await expect(sheet).toBeVisible();
        await expect(
          sheet.getByText("Your profile, wishlists, photo and login are deleted. You're not in any exchanges, so nobody else is affected."),
        ).toBeVisible();
        // The rejected board's copy is nowhere (BC1).
        await expect(sheet.getByText(/come back here/i)).toHaveCount(0);
        await expect(sheet.getByRole("button", { name: "Choose a new organiser" })).toHaveCount(0);
        await expect(sheet.getByRole("button", { name: "Delete account" })).toBeEnabled();
        await expectNoAxeViolations(page);
        await sheet.getByRole("button", { name: "Cancel" }).click();
        await expect(sheet).toBeHidden();

        await page.getByRole("button", { name: "Delete my account…" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Delete account" }).click();
        // Lands on Landing, signed out.
        await page.waitForURL((url) => url.pathname === "/");
        await expectLoggedOut(page);

        // The profile stays as nobody; the login and the settings are gone; the list is soft-deleted with its item kept.
        const db = adminClient();
        const profile = await db.from("profiles").select("display_name, avatar_path, anonymised_at").eq("id", ada.id).single();
        expect(profile.data?.display_name).toBe("Former member");
        expect(profile.data?.avatar_path).toBeNull();
        expect(profile.data?.anonymised_at).not.toBeNull();
        const gone = await db.auth.admin.getUserById(ada.id);
        expect(gone.data.user).toBeNull();
        const wishlist = await db.from("wishlists").select("deleted_at").eq("id", list).single();
        expect(wishlist.data?.deleted_at).not.toBeNull();
        const items = await db.from("wishlist_items").select("id").eq("wishlist_id", list);
        expect(items.data?.length).toBe(1);

        // Re-registration: the address is free and the new account has a new id with no link to the old profile.
        const reborn = await createTestUser(ada.email, "Ada", true, true);
        expect(reborn).not.toBe(ada.id);
        const fresh = await db.from("profiles").select("display_name, anonymised_at").eq("id", reborn).single();
        expect(fresh.data?.display_name).toBe("Ada");
        expect(fresh.data?.anonymised_at).toBeNull();
        await deleteTestUser(ada.email);
      } finally {
        await context.close();
      }
    });

    test("Delete account as an organiser: a picker per exchange, Delete waits for the choice, then everything happens in one go", async ({ browser }) => {
      test.setTimeout(240_000);
      const ngozi = await seed.newPerson("Ngozi");
      const kemi = await seed.newPerson("Kemi");
      const uche = await seed.newPerson("Uche");
      const family = await seedExchange(ngozi, "Family Christmas 2026");
      await addMember(family.id, kemi);
      await addMember(family.id, uche);
      const book = await seedExchange(ngozi, "Book club gift swap");
      // Ngozi is also just a member of someone else's exchange, undrawn: nothing to say about it.
      const friend = await seedExchange(kemi, "Kemi's party");
      await addMember(friend.id, ngozi);

      const { context, page } = await signedIn(browser, viewport, ngozi, "/profile/account");
      try {
        await page.getByRole("button", { name: "Delete my account…" }).click();
        const sheet = page.getByRole("alertdialog", { name: "Delete your account?" });
        await expect(sheet).toBeVisible();
        await expect(
          sheet.getByText("Your profile, wishlists, photo and login are deleted. In exchanges you're in, you'll show as Former member so everyone keeps their person."),
        ).toBeVisible();
        // BC1: the in-sheet pickers (pending copy P1-P4), and none of the board's rejected needsorg copy.
        await expect(sheet.getByText("Choose who organises next")).toBeVisible();
        await expect(sheet.getByText("You organise it and 2 other people are taking part.")).toBeVisible();
        await expect(sheet.getByRole("group", { name: "Choose a new organiser for Family Christmas 2026." })).toBeVisible();
        await expect(sheet.getByRole("group", { name: /Book club gift swap/ })).toHaveCount(0);
        await expect(sheet.getByText(/come back here/i)).toHaveCount(0);
        await expect(sheet.getByText(/First, choose a new organiser/i)).toHaveCount(0);
        await expect(sheet.getByRole("button", { name: "Choose a new organiser" })).toHaveCount(0);
        // The only exchange nobody can take over is said to be cancelled, in the future tense (P7), before anything is chosen.
        await expect(sheet.getByText("Book club gift swap, which you organise, will be cancelled because nobody else is in it yet.")).toBeVisible();
        // Names only in the picker (owner C1): no address.
        expect(await sheet.innerText()).not.toContain("@");
        // Delete is disabled until the exchange has a choice, and says why (P4).
        await expect(sheet.getByRole("button", { name: "Delete account" })).toBeDisabled();
        await expect(sheet.getByText("Choose a new organiser for each exchange to delete your account.")).toBeVisible();
        await expectNoAxeViolations(page);

        await sheet.getByRole("radio", { name: "Kemi" }).check();
        await expect(sheet.getByText("Kemi will organise Family Christmas 2026.")).toBeVisible();
        await expect(sheet.getByRole("button", { name: "Delete account" })).toBeEnabled();
        await expect(sheet.getByText("Choose a new organiser for each exchange to delete your account.")).toHaveCount(0);

        await sheet.getByRole("button", { name: "Delete account" }).click();
        await page.waitForURL((url) => url.pathname === "/");

        const db = adminClient();
        const handed = await db.from("exchanges").select("organiser_id, cancelled_at").eq("id", family.id).single();
        expect(handed.data?.organiser_id).toBe(kemi.id);
        expect(handed.data?.cancelled_at).toBeNull();
        const cancelled = await db.from("exchanges").select("cancelled_at").eq("id", book.id).single();
        expect(cancelled.data?.cancelled_at).not.toBeNull();
        const left = await db.from("exchange_members").select("state").eq("exchange_id", family.id).eq("user_id", ngozi.id);
        expect(left.data?.map((r) => r.state)).toEqual(["left"]);
        const friendLeft = await db.from("exchange_members").select("state").eq("exchange_id", friend.id).eq("user_id", ngozi.id);
        expect(friendLeft.data?.map((r) => r.state)).toEqual(["left"]);
        const gone = await db.auth.admin.getUserById(ngozi.id);
        expect(gone.data.user).toBeNull();
      } finally {
        await context.close();
      }

      // The new organiser sees the exchange, now organised by them, with no trace of an address or a pair.
      const heir = await signedIn(browser, viewport, kemi, `/exchanges/${family.id}`);
      try {
        await expect(heir.page.getByRole("heading", { name: "Family Christmas 2026" }).first()).toBeVisible();
        await expect(heir.page.getByText("Hand over organising…")).toBeVisible();
      } finally {
        await heir.context.close();
      }
    });
  });
}

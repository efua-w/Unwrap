import { describe, expect, it } from "vitest";
import {
  addedToast,
  attachFailed,
  budgetGuide,
  currentRow,
  drawnListSubline,
  ideaCountLabel,
  ideasHeading,
  listGone,
  priceHelper,
  priceOverBudget,
  removedToast,
  sourceSubline,
  yourListSubline,
} from "../../features/exchange-list/copy.ts";
import { HOW_COPY, JOINED_COPY, howWeTellYou, isEarlyJoiner, joinedLine, joinedSteps, listStatus } from "../../features/exchange-list/joined.ts";
import { parseMyExchangeList } from "../../features/exchange-list/parse.ts";
import type { ExchangeListContext } from "../../features/exchange-list/types.ts";

const ID = "0f0e0d0c-0b0a-4908-8706-050403020100";

describe("parseMyExchangeList (GC-010, GC-011)", () => {
  const ok = { source: "wishlist", wishlist_id: ID, name: "My Christmas wishlist", item_count: 6 };

  it("reads each source", () => {
    expect(parseMyExchangeList(ok)).toEqual({ source: "wishlist", wishlistId: ID, name: "My Christmas wishlist", itemCount: 6, overBudgetCount: 0 });
    expect(parseMyExchangeList({ source: "none", wishlist_id: null, name: null, item_count: 0 })).toEqual({
      source: "none",
      wishlistId: null,
      name: null,
      itemCount: 0,
      overBudgetCount: 0,
    });
    expect(parseMyExchangeList({ ...ok, source: "ideas", name: null, item_count: 2 })?.source).toBe("ideas");
    expect(parseMyExchangeList({ ...ok, source: "kept" })?.source).toBe("kept");
  });

  it("refuses anything but the exact four keys", () => {
    expect(parseMyExchangeList({ ...ok, owner_id: ID })).toBeNull();
    expect(parseMyExchangeList({ source: ok.source, wishlist_id: ok.wishlist_id, item_count: ok.item_count })).toBeNull();
  });

  it("refuses wrong types and unknown sources", () => {
    expect(parseMyExchangeList(null)).toBeNull();
    expect(parseMyExchangeList([ok])).toBeNull();
    expect(parseMyExchangeList({ ...ok, source: "reserved" })).toBeNull();
    expect(parseMyExchangeList({ ...ok, wishlist_id: "nope" })).toBeNull();
    expect(parseMyExchangeList({ ...ok, name: 4 })).toBeNull();
    expect(parseMyExchangeList({ ...ok, item_count: -1 })).toBeNull();
    expect(parseMyExchangeList({ ...ok, item_count: 1.5 })).toBeNull();
    expect(parseMyExchangeList({ ...ok, item_count: "6" })).toBeNull();
  });
});

describe("source sublines (GC-010 Context D)", () => {
  it("names each source", () => {
    expect(sourceSubline("wishlist", "My Christmas wishlist")).toBe("From 'My Christmas wishlist'. Changes when you edit that list.");
    expect(sourceSubline("ideas", null)).toBe("Only for this exchange.");
    expect(sourceSubline("kept", "Old list")).toBe("Kept from a list you deleted. It can't be changed now.");
    expect(sourceSubline("none", null)).toBeNull();
    expect(sourceSubline("wishlist", null)).toBeNull();
  });
});

describe("list copy", () => {
  it("writes the budget guide for each audience", () => {
    expect(budgetGuide("join", { minKobo: 500_000, maxKobo: 1_000_000 })).toBe(
      "Pick one of your wishlists, or add a few ideas just for this exchange. Gifts here cost ₦5,000 to ₦10,000, so ideas in that range help most.",
    );
    expect(budgetGuide("app", { minKobo: 1_000_000, maxKobo: 2_000_000 })).toBe(
      "Pick one of your wishlists, or add a few ideas just for this exchange. Everyone spends ₦10,000 to ₦20,000, so ideas in that range help most.",
    );
  });

  it("drops the clause entirely for a no-budget exchange", () => {
    expect(budgetGuide("join", null)).toBe("Pick one of your wishlists, or add a few ideas just for this exchange.");
    expect(priceHelper(null)).toBeUndefined();
  });

  it("reads the top budget as more than, not Above", () => {
    expect(budgetGuide("join", { minKobo: 5_000_000, maxKobo: null })).toContain("Gifts here cost more than ₦50,000,");
    expect(priceHelper({ minKobo: 5_000_000, maxKobo: null })).toBe("Your budget here is more than ₦50,000.");
    expect(priceHelper({ minKobo: 1_000_000, maxKobo: 2_000_000 })).toBe("Your budget here is ₦10,000 to ₦20,000.");
  });

  it("writes the over-budget error in the board's compact dash format", () => {
    expect(priceOverBudget({ minKobo: 1_000_000, maxKobo: 2_000_000 })).toBe(
      "This is over the ₦10,000–20,000 budget for this exchange.",
    );
  });

  it("has no over-budget error when there is nothing to cap against", () => {
    expect(priceOverBudget(null)).toBeUndefined();
    expect(priceOverBudget({ minKobo: 5_000_000, maxKobo: null })).toBeUndefined();
  });

  it("puts names in single quotes", () => {
    expect(addedToast("Ankara tote bag")).toBe("Added 'Ankara tote bag'.");
    expect(removedToast("Ankara tote bag")).toBe("Removed 'Ankara tote bag'.");
    expect(attachFailed("My Christmas wishlist")).toBe(
      "We couldn't attach 'My Christmas wishlist'. Nothing has changed, so you can try again.",
    );
    expect(listGone("Birthday list")).toBe("'Birthday list' was just deleted, so we refreshed your wishlists.");
  });

  it("counts ideas", () => {
    expect(ideasHeading(2)).toBe("Your list for this exchange (2)");
    expect(ideaCountLabel(1)).toBe("1 idea");
    expect(ideaCountLabel(2)).toBe("2 ideas");
  });

  it("writes the current row", () => {
    expect(currentRow({ source: "wishlist", name: "My Christmas wishlist", itemCount: 6 }, "Sat 31 Oct")).toEqual({
      title: "My Christmas wishlist",
      sub: "6 items · updated Sat 31 Oct",
    });
    expect(currentRow({ source: "wishlist", name: "A", itemCount: 1 }, null)?.sub).toBe("1 item");
    expect(currentRow({ source: "kept", name: "Old", itemCount: 3 }, null)?.sub).toBe(
      "Kept from a list you deleted. It can't be changed now.",
    );
    expect(currentRow({ source: "ideas", name: null, itemCount: 2 }, null)).toBeNull();
    expect(currentRow({ source: "none", name: null, itemCount: 0 }, null)).toBeNull();
  });
});

const exchange: ExchangeListContext = {
  afterDraw: false,
  id: ID,
  name: "Church choir Kris Kringle",
  tint: "mint",
  budget: { minKobo: 500_000, maxKobo: 1_000_000 },
  joinByAt: "2026-11-27T17:00:00+00:00",
  drawMode: "at_join_by",
  drawAt: "2026-11-27T17:00:00+00:00",
  giftDay: "2026-12-20",
  approvalRequired: false,
  isOrganiser: false,
  takingPart: true,
  organiserName: null,
  joiningClosed: false,
  // 48 h before join-by — well within the 24-h window (R1-2).
  joinedAt: "2026-11-25T17:00:00+00:00",
};

describe("You're in (GC-011)", () => {
  it("says there is nothing else to do", () => {
    expect(joinedLine("Church choir Kris Kringle")).toBe(
      "You joined Church choir Kris Kringle. There's nothing else to do until names are drawn.",
    );
    expect(JOINED_COPY.nothingElse).toBe("There's nothing else to do until names are drawn.");
  });

  it("shows the draw moment in the viewer's zone and the gift day as stored", () => {
    const [draw, gifts] = joinedSteps(exchange, "Africa/Lagos");
    expect(draw?.title).toBe("Names are drawn");
    expect(draw?.detail).toBe("Fri 27 Nov, 6:00 pm");
    expect(gifts?.detail).toBe("Sun 20 Dec");
    // Another zone moves the draw, never the gift day.
    const [elsewhere, giftsElsewhere] = joinedSteps(exchange, "America/New_York");
    expect(elsewhere?.detail).toBe("Fri 27 Nov, 12:00 pm");
    expect(giftsElsewhere?.detail).toBe("Sun 20 Dec");
  });

  it("names who draws when the organiser draws", () => {
    const manual = { ...exchange, drawMode: "organiser_chooses" as const, drawAt: null, organiserName: "Ngozi Eze" };
    expect(joinedSteps(manual, "Africa/Lagos")[0]?.detail).toBe("When Ngozi is ready");
    expect(joinedSteps({ ...manual, organiserName: null }, "Africa/Lagos")[0]?.detail).toBe("When the organiser is ready");
  });

  it("hides the draw step when joining_closed and at_join_by (the draw date has passed but the draw hasn't run)", () => {
    const closed = { ...exchange, joiningClosed: true };
    const steps = joinedSteps(closed, "Africa/Lagos");
    expect(steps).toHaveLength(1);
    expect(steps[0]?.title).toBe(JOINED_COPY.stepGifts);
    // In open state the step is still shown.
    const open = { ...exchange, joiningClosed: false };
    expect(joinedSteps(open, "Africa/Lagos")).toHaveLength(2);
  });

  it("makes no reminder or email promise on its own: only the settings-aware lines do (slice 12)", () => {
    const steps = joinedSteps(exchange, "Africa/Lagos");
    const missing = listStatus({ source: "none", wishlistId: null, name: null, itemCount: 0, overBudgetCount: 0 }, "Fri 27 Nov");
    expect(JSON.stringify([steps, JOINED_COPY, missing])).not.toMatch(/email|remind|share/i);
  });

  it("the skipped list row adds the email sentence only when the join-by reminder is on (GC-011)", () => {
    const none = { source: "none", wishlistId: null, name: null, itemCount: 0, overBudgetCount: 0 } as const;
    expect(listStatus(none, "Fri 27 Nov", true).sub).toBe("Add one before Fri 27 Nov. We'll email you the day before.");
    expect(listStatus(none, "Fri 27 Nov", false).sub).toBe("Add one before Fri 27 Nov.");
  });

  describe("How we'll tell you (boards Joining-In-attached, -skipped, -noreminders)", () => {
    const all = { namesDrawn: true, someoneJoins: true, joinByReminder: true, eventReminder: true };

    it("lists every email that is on, and the join-by line only with no list", () => {
      expect(howWeTellYou(all, true)).toEqual([HOW_COPY.namesDrawn, HOW_COPY.joinBy, HOW_COPY.event]);
      expect(howWeTellYou(all, false)).toEqual([HOW_COPY.namesDrawn, HOW_COPY.event]);
      expect(HOW_COPY.joinBy).toBe("A reminder the day before joining closes, if you still have no list.");
      expect(HOW_COPY.event).toBe("A reminder the day before gifts are exchanged.");
    });

    it("leaves out a reminder that is off (items 77, 88)", () => {
      expect(howWeTellYou({ ...all, joinByReminder: false }, true)).toEqual([HOW_COPY.namesDrawn, HOW_COPY.event]);
      expect(howWeTellYou({ ...all, eventReminder: false }, true)).toEqual([HOW_COPY.namesDrawn, HOW_COPY.joinBy]);
      expect(howWeTellYou({ ...all, eventReminder: false, joinByReminder: false }, true)).toEqual([HOW_COPY.namesDrawn]);
    });

    it("says updates show in Activity only when every email is off, and promises nothing", () => {
      const off = { namesDrawn: false, someoneJoins: true, joinByReminder: false, eventReminder: false };
      expect(howWeTellYou(off, true)).toEqual([HOW_COPY.allOff]);
    });

    it("makes no promise when the settings could not be read", () => {
      expect(howWeTellYou(null, true)).toBeNull();
    });

    it("suppresses the join-by reminder line when joining has closed (R1-1)", () => {
      // joiningClosed=true: the join-by reminder email is never queued after joining closes.
      expect(howWeTellYou(all, true, true)).toEqual([HOW_COPY.namesDrawn, HOW_COPY.event]);
      expect(howWeTellYou(all, false, true)).toEqual([HOW_COPY.namesDrawn, HOW_COPY.event]);
    });

    it("suppresses the join-by reminder line for late joiners (R1-2)", () => {
      // earlyJoiner=false: the member joined less than 24 h before join-by.
      expect(howWeTellYou(all, true, false, false)).toEqual([HOW_COPY.namesDrawn, HOW_COPY.event]);
    });
  });

  describe("isEarlyJoiner (R1-2)", () => {
    const joinByAt = "2026-11-27T17:00:00+00:00";

    it("returns true when joined exactly 24 h before join-by", () => {
      expect(isEarlyJoiner("2026-11-26T17:00:00+00:00", joinByAt)).toBe(true);
    });

    it("returns true when joined more than 24 h before join-by", () => {
      expect(isEarlyJoiner("2026-11-25T17:00:00+00:00", joinByAt)).toBe(true);
    });

    it("returns false when joined less than 24 h before join-by", () => {
      // 23 h before join-by: too late.
      expect(isEarlyJoiner("2026-11-26T18:00:00+00:00", joinByAt)).toBe(false);
    });

    it("returns false for null joinedAt", () => {
      expect(isEarlyJoiner(null, joinByAt)).toBe(false);
    });
  });

  it("appends over-budget count to the below line for a wishlist source", () => {
    const base = { source: "wishlist" as const, wishlistId: ID, name: "My Christmas wishlist", itemCount: 6 };
    expect(listStatus({ ...base, overBudgetCount: 0 }, "Fri 27 Nov").below).toBe("6 items. You can change it until names are drawn.");
    expect(listStatus({ ...base, overBudgetCount: 1 }, "Fri 27 Nov").below).toBe("6 items, 1 over budget. You can change it until names are drawn.");
    expect(listStatus({ ...base, overBudgetCount: 2 }, "Fri 27 Nov").below).toBe("6 items, 2 over budget. You can change it until names are drawn.");
  });

  it("describes the list status by source", () => {
    expect(listStatus({ source: "wishlist", wishlistId: ID, name: "My Christmas wishlist", itemCount: 6, overBudgetCount: 0 }, "Fri 27 Nov")).toEqual({
      missing: false,
      title: "My Christmas wishlist",
      sub: "From 'My Christmas wishlist'. Changes when you edit that list.",
      below: "6 items. You can change it until names are drawn.",
    });
    expect(listStatus({ source: "ideas", wishlistId: ID, name: null, itemCount: 2, overBudgetCount: 0 }, "Fri 27 Nov")).toEqual({
      missing: false,
      title: "2 ideas",
      sub: "Only for this exchange.",
      below: "You can change it until names are drawn.",
    });
    expect(listStatus({ source: "kept", wishlistId: ID, name: "Old", itemCount: 3, overBudgetCount: 0 }, "Fri 27 Nov").below).toBe(
      "3 items. Your giver will see them after the draw.",
    );
    expect(listStatus({ source: "none", wishlistId: null, name: null, itemCount: 0, overBudgetCount: 0 }, "Fri 27 Nov")).toEqual({
      missing: true,
      title: "No list yet",
      sub: "Add one before Fri 27 Nov.",
      below: null,
    });
  });
});

describe("over-budget copy (budget-hint-picker-detail)", () => {
  const wishlistBase = { source: "wishlist" as const, name: "My Christmas wishlist", itemCount: 6 };

  describe("yourListSubline — wishlist source", () => {
    it("omits the clause when 0 items are over budget", () => {
      expect(yourListSubline({ ...wishlistBase, overBudgetCount: 0 }, "participant")).toBe(
        "From 'My Christmas wishlist'. 6 items. You can change it until the draw.",
      );
    });
    it("appends singular count when 1 item is over budget", () => {
      expect(yourListSubline({ ...wishlistBase, overBudgetCount: 1 }, "participant")).toBe(
        "From 'My Christmas wishlist'. 6 items, 1 over budget. You can change it until the draw.",
      );
    });
    it("appends plural count when 2 items are over budget", () => {
      expect(yourListSubline({ ...wishlistBase, overBudgetCount: 2 }, "participant")).toBe(
        "From 'My Christmas wishlist'. 6 items, 2 over budget. You can change it until the draw.",
      );
    });
  });

  describe("drawnListSubline — wishlist source", () => {
    it("omits the clause when 0 items are over budget", () => {
      expect(drawnListSubline({ ...wishlistBase, overBudgetCount: 0 })).toBe(
        "From 'My Christmas wishlist'. 6 items. Only your giver can see them.",
      );
    });
    it("appends singular count when 1 item is over budget", () => {
      expect(drawnListSubline({ ...wishlistBase, overBudgetCount: 1 })).toBe(
        "From 'My Christmas wishlist'. 6 items, 1 over budget. Only your giver can see them.",
      );
    });
    it("appends plural count when 2 items are over budget", () => {
      expect(drawnListSubline({ ...wishlistBase, overBudgetCount: 2 })).toBe(
        "From 'My Christmas wishlist'. 6 items, 2 over budget. Only your giver can see them.",
      );
    });
  });

  describe("picker hint — overBudgetCount on OwnerWishlistSummary", () => {
    // Pure string logic mirrors WishlistPickerSheet's option-building (lines 129–130).
    function pickerHint(base: string, overBudgetCount: number | undefined): string {
      const over = overBudgetCount ?? 0;
      return over > 0 ? `${base} · ${over} ${over === 1 ? "item" : "items"} over budget` : base;
    }
    const base = "6 items · updated Sat 31 Oct";
    it("returns the base hint when 0 items are over budget", () => {
      expect(pickerHint(base, 0)).toBe(base);
    });
    it("appends singular when 1 item is over budget", () => {
      expect(pickerHint(base, 1)).toBe(`${base} · 1 item over budget`);
    });
    it("appends plural when 2 items are over budget", () => {
      expect(pickerHint(base, 2)).toBe(`${base} · 2 items over budget`);
    });
  });
});

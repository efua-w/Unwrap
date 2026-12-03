import { describe, expect, it } from "vitest";
import { CANCEL_COPY, CANCELLED_COPY, COMPLETE_COPY, HAND_OVER_COPY, NEVER_DRAWN_COPY } from "@/features/exchanges/finish-copy";
import { REPAIR_COPY } from "@/features/exchanges/repair-copy";
import { closesByItselfDay } from "@/features/exchanges/closes";

// Slice 15 (GCO-013, GCO-014, GCO-015): the board strings are exact (docs/tasks/slice-15.md "Board copy"), and the day an exchange closes
// by itself is the gift day plus 7.
describe("closesByItselfDay (GCO-015)", () => {
  it("is seven days after the gift day", () => {
    expect(closesByItselfDay("2026-12-19")).toBe("Sat 26 Dec");
  });

  it("crosses a month and a year", () => {
    expect(closesByItselfDay("2026-12-28")).toBe("Mon 4 Jan");
    expect(closesByItselfDay("2026-02-25")).toBe("Wed 4 Mar");
  });
});

describe("cancel copy (GCO-013)", () => {
  it("has the board's three bodies and buttons", () => {
    expect(CANCEL_COPY.title("Office Secret Santa")).toBe("Cancel Office Secret Santa?");
    expect(CANCEL_COPY.bodyBefore).toBe("Everyone is told by email. Wishlists stay with their owners. This can't be undone.");
    expect(CANCEL_COPY.bodyAfter).toBe(
      "Names are already drawn. The pairs stay unreadable, so nobody will ever see them. Everyone is told by email, and wishlists stay with their owners. This can't be undone.",
    );
    expect(CANCEL_COPY.bodyAlone).toBe("Nobody else has joined, so there's nobody to tell. This can't be undone.");
    expect([CANCEL_COPY.confirm, CANCEL_COPY.handOverInstead, CANCEL_COPY.keep]).toEqual(["Cancel exchange", "Hand over organising instead", "Keep exchange"]);
    expect([CANCEL_COPY.action, CANCEL_COPY.insteadAction]).toEqual(["Cancel exchange…", "Cancel exchange instead…"]);
    expect(CANCEL_COPY.toast("Office Secret Santa")).toBe("Office Secret Santa is cancelled. Everyone was told.");
  });

  it("has the cancelled page and the Past row", () => {
    expect(CANCELLED_COPY.title("Office Secret Santa")).toBe("Office Secret Santa was cancelled");
    expect(CANCELLED_COPY.body("Ada")).toBe("Ada cancelled it, and everyone in it was told. Your wishlist is still yours to use.");
    expect(CANCELLED_COPY.cta).toBe("Back to Home");
    expect(CANCELLED_COPY.pastRow("Ada")).toBe("Cancelled by Ada.");
  });

  it("restores the only-2-left body's cancel clause (owner Q2)", () => {
    expect(REPAIR_COPY.onlyTwoBody).toBe("Names need at least 3 people. Invite more people and names are drawn again, or cancel the exchange.");
  });
});

describe("hand over copy (GCO-014)", () => {
  it("has the board's picker and both confirmations", () => {
    expect(HAND_OVER_COPY.pickTitle).toBe("Who takes over?");
    expect(HAND_OVER_COPY.pickLegend("Office Secret Santa")).toBe("Taking part in Office Secret Santa");
    expect(HAND_OVER_COPY.pickPrivacy).toBe("They won't see who got whom either.");
    expect(HAND_OVER_COPY.confirmTitle("Tolu", "Office Secret Santa")).toBe("Make Tolu the organiser of Office Secret Santa?");
    expect(HAND_OVER_COPY.confirmBodyTakingPart("Tolu")).toBe(
      "It happens straight away. Tolu can't decline, but can pass it on. You stay in the exchange and keep your person.",
    );
    expect(HAND_OVER_COPY.confirmBodyOnlyOrganising("Tolu", "Office Secret Santa")).toBe(
      "You're not taking part, so you'll leave Office Secret Santa. Tolu will be the organiser straight away and can pass it on.",
    );
    expect(HAND_OVER_COPY.confirmPrivacy("Tolu")).toBe("Tolu gets no access to the draw. Nobody can see who got whom.");
    expect(HAND_OVER_COPY.confirm("Tolu")).toBe("Make Tolu the organiser");
    expect(HAND_OVER_COPY.toastStay("Tolu")).toBe("Tolu is now the organiser. Everyone was told.");
    expect(HAND_OVER_COPY.toastLeft("Tolu", "Office Secret Santa")).toBe("Tolu is now the organiser of Office Secret Santa. You've left it.");
  });
});

describe("complete copy (GCO-015)", () => {
  it("has the board's card, sheet and finished lines", () => {
    expect(COMPLETE_COPY.cardTitle("Sat 19 Dec")).toBe("Gifts were exchanged on Sat 19 Dec");
    expect(COMPLETE_COPY.cardBody("Sat 26 Dec")).toBe("Mark it as complete to wrap things up. If you don't, it closes by itself on Sat 26 Dec.");
    expect(COMPLETE_COPY.action).toBe("Mark as complete…");
    expect(COMPLETE_COPY.title("Office Secret Santa")).toBe("Mark Office Secret Santa as complete?");
    expect(COMPLETE_COPY.body("Sat 26 Dec")).toBe(
      "After this, nothing can be edited, cancelled, left or fixed, and got-it marks freeze. If you don't, it closes by itself on Sat 26 Dec.",
    );
    expect([COMPLETE_COPY.confirm, COMPLETE_COPY.keep]).toEqual(["Mark as complete", "Not yet"]);
    expect(COMPLETE_COPY.toast("Office Secret Santa")).toBe("Office Secret Santa is complete.");
    expect(COMPLETE_COPY.headerLine("Sat 19 Dec")).toBe("Complete. Gifts were exchanged on Sat 19 Dec.");
    expect(COMPLETE_COPY.finishedMember).toBe("There's nothing left to do here. Your wishlist is still yours to use.");
    expect(COMPLETE_COPY.finishedOrganiser).toBe("Everyone was told it's complete. It's now under Past, and nothing here can change.");
    expect(COMPLETE_COPY.passedBody("Sat 26 Dec")).toBe("This exchange closes on Sat 26 Dec. Until then you can still open their wishlist.");
  });

  it("never says who someone bought for (owner Q3)", () => {
    expect(JSON.stringify(COMPLETE_COPY)).not.toMatch(/bought for/i);
  });

  it("has the story's never-drawn sentences", () => {
    expect(NEVER_DRAWN_COPY.title).toBe("The event date has passed and names were never drawn.");
    expect(NEVER_DRAWN_COPY.action).toBe("Set a new event date");
    expect(NEVER_DRAWN_COPY.member("Ada")).toBe("Waiting for Ada to set new dates.");
  });
});

import { describe, expect, it } from "vitest";
import { DELETE_COPY, EXPORT_COPY, PROFILE_COPY } from "../../features/account/account-copy.ts";
import { canDelete, needsChoice, summaryLines, toHandovers } from "../../features/account/delete-plan.ts";
import type { DeletionExchange } from "../../features/account/types.ts";
import { DELETE_ATTACHED_COPY, joinNames } from "../../features/wishlists/copy.ts";
import { EMAIL_CHANGE_MAX_AGE_S, parseEmailChangeJson, parseEmailChangeState } from "../../lib/auth/email-change-state.ts";
import { DISPLAY_NAME_MAX } from "../../lib/auth/display-name.ts";

const NOW = 1_800_000_000_000;

describe("Delete account sheet rules (GC-028, BC1)", () => {
  const family: DeletionExchange = {
    exchangeId: "x-family",
    name: "Family Christmas 2026",
    youOrganise: true,
    drawn: false,
    candidates: [
      { memberId: "m-kemi", name: "Kemi Adeyemi" },
      { memberId: "m-uche", name: "Uche Obi" },
    ],
    organiserName: "Ada Obi",
  };
  const office: DeletionExchange = {
    exchangeId: "x-office",
    name: "Office Secret Santa",
    youOrganise: false,
    drawn: true,
    candidates: [],
    organiserName: "Ifeoma Eze",
  };
  const book: DeletionExchange = {
    exchangeId: "x-book",
    name: "Book club gift swap",
    youOrganise: true,
    drawn: false,
    candidates: [],
    organiserName: "Ada Obi",
  };
  const quiet: DeletionExchange = { ...office, exchangeId: "x-quiet", name: "Quiet one", drawn: false };
  const plan = [family, office, book];

  it("asks for a choice only for an exchange the person organises and someone could take over", () => {
    expect(needsChoice(plan).map((x) => x.exchangeId)).toEqual(["x-family"]);
    expect(needsChoice([office, book, quiet])).toEqual([]);
  });

  it("keeps Delete disabled until every organised exchange has a choice", () => {
    expect(canDelete(plan, {})).toBe(false);
    expect(canDelete(plan, { "x-family": "m-kemi" })).toBe(true);
    expect(canDelete([office, book], {})).toBe(true);
    expect(canDelete([], {})).toBe(true);
  });

  it("does not accept a choice that is not one of that exchange's candidates", () => {
    expect(canDelete(plan, { "x-family": "m-somebody-else" })).toBe(false);
    expect(toHandovers(plan, { "x-family": "m-somebody-else" })).toEqual([]);
  });

  it("requires one choice per exchange when the person organises several", () => {
    const second: DeletionExchange = { ...family, exchangeId: "x-second", name: "Second", candidates: [{ memberId: "m-z", name: "Zainab" }] };
    expect(canDelete([family, second], { "x-family": "m-kemi" })).toBe(false);
    expect(canDelete([family, second], { "x-family": "m-kemi", "x-second": "m-z" })).toBe(true);
  });

  it("sends {exchange, member} for each choice and nothing for an exchange that will be cancelled or is only joined", () => {
    expect(toHandovers(plan, { "x-family": "m-uche", "x-office": "m-whatever", "x-book": "m-whatever" })).toEqual([
      { exchange: "x-family", member: "m-uche" },
    ]);
  });

  it("describes what Delete will do, in the future tense, with the board's words (P5, P6, P7)", () => {
    expect(summaryLines(plan, { "x-family": "m-kemi" }).map((l) => l.text)).toEqual([
      "Kemi will organise Family Christmas 2026.",
      "Office Secret Santa: names are drawn, so Ifeoma will fix the pairs. Nobody sees any names.",
      "Book club gift swap, which you organise, will be cancelled because nobody else is in it yet.",
    ]);
  });

  it("says nothing about a hand-over until the person is chosen, and nothing for an undrawn exchange that is only joined", () => {
    expect(summaryLines([family, quiet], {})).toEqual([]);
  });

  it("names the chosen person as the one who fixes the pairs when the person organises a drawn exchange they take part in", () => {
    const drawnFamily = { ...family, drawn: true };
    expect(summaryLines([drawnFamily], { "x-family": "m-uche" }).map((l) => l.text)).toEqual([
      "Uche will organise Family Christmas 2026.",
      "Family Christmas 2026: names are drawn, so Uche will fix the pairs. Nobody sees any names.",
    ]);
  });

  it("never uses the rejected sequential copy (BC1)", () => {
    const all = JSON.stringify({ ...DELETE_COPY, lines: summaryLines(plan, { "x-family": "m-kemi" }) });
    expect(all).not.toMatch(/First, choose a new organiser/i);
    expect(all).not.toMatch(/come back here/i);
    expect(DELETE_COPY.confirm).toBe("Delete account");
    expect(all).not.toContain('"Choose a new organiser"');
  });

  it("states a count of other people with the right number", () => {
    expect(DELETE_COPY.pickHint(1)).toBe("You organise it and 1 other person is taking part.");
    expect(DELETE_COPY.pickHint(7)).toBe("You organise it and 7 other people are taking part.");
  });
});

describe("account copy (BC2, BC4, D3)", () => {
  it("has no phone anywhere", () => {
    expect(JSON.stringify({ PROFILE_COPY, EXPORT_COPY, DELETE_COPY })).not.toMatch(/phone|sms/i);
  });
  it("keeps the initials line and offers no photo button (BC4)", () => {
    expect(PROFILE_COPY.initials).toBe("Until then, people see your initials.");
    expect(JSON.stringify(PROFILE_COPY)).not.toContain("Add a photo");
  });
  it("limits the name to 50 (D3)", () => {
    expect(DISPLAY_NAME_MAX).toBe(50);
  });
  it("words the export the way the board does", () => {
    expect(EXPORT_COPY.body("am•••••@gmail.com")).toBe(
      "We'll email a file with your profile, wishlists and exchanges to am•••••@gmail.com. You can ask up to 3 times a day.",
    );
    expect(EXPORT_COPY.limit).toBe("You've asked 3 times today. You can ask again tomorrow.");
  });
});

describe("the attached-list delete confirmation (GC-030)", () => {
  it("names every exchange", () => {
    expect(joinNames([])).toBe("");
    expect(joinNames(["A"])).toBe("A");
    expect(joinNames(["A", "B"])).toBe("A and B");
    expect(joinNames(["A", "B", "C"])).toBe("A, B and C");
  });

  it("matches the board for several items in two exchanges", () => {
    expect(DELETE_ATTACHED_COPY.withItems(6, ["Office Secret Santa", "Family Christmas 2026"])).toBe(
      "Its 6 items stay in Office Secret Santa and Family Christmas 2026, so your givers can still see them. They won't change after this.",
    );
  });

  it("reads right for one item and one exchange", () => {
    expect(DELETE_ATTACHED_COPY.withItems(1, ["Office Secret Santa"])).toBe(
      "Its 1 item stays in Office Secret Santa, so your giver can still see it. It won't change after this.",
    );
  });

  it("says an empty list comes out of the exchange and Undo does not put it back", () => {
    expect(DELETE_ATTACHED_COPY.noItems(["Office Secret Santa"])).toBe(
      "It has no items, so it comes out of Office Secret Santa. Undo brings the list back, but not into that exchange.",
    );
  });
});

describe("the email-change state cookie (GC-025)", () => {
  const good = { v: 1, email: "new@example.com", sentAt: NOW - 60_000 };

  it("accepts the shape it wrote", () => {
    expect(parseEmailChangeState(good, NOW)).toEqual(good);
    expect(parseEmailChangeJson(JSON.stringify(good), NOW)).toEqual(good);
  });

  it("drops anything stale, forged or malformed", () => {
    expect(parseEmailChangeState({ ...good, sentAt: NOW - (EMAIL_CHANGE_MAX_AGE_S + 1) * 1000 }, NOW)).toBeNull();
    expect(parseEmailChangeState({ ...good, sentAt: NOW + 10 * 60_000 }, NOW)).toBeNull();
    expect(parseEmailChangeState({ ...good, email: "New@Example.com" }, NOW)).toBeNull();
    expect(parseEmailChangeState({ ...good, email: "nope" }, NOW)).toBeNull();
    expect(parseEmailChangeState({ ...good, v: 2 }, NOW)).toBeNull();
    expect(parseEmailChangeState(null, NOW)).toBeNull();
    expect(parseEmailChangeState([], NOW)).toBeNull();
    expect(parseEmailChangeJson("{not json", NOW)).toBeNull();
    expect(parseEmailChangeJson(undefined, NOW)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { toActivityItem } from "@/features/activity/group";
import { parseActivityRows } from "@/features/activity/parse";
import type { ActivityRow } from "@/features/activity/types";
import { activeReopen, effectiveJoinBy } from "@/features/exchanges/join-by";
import {
  leaversText,
  otherNames,
  parseRepairStatus,
  peopleNeedText,
  repairAction,
  repairBody,
  repairHeadline,
  repairHint,
} from "@/features/exchanges/repair";
import { CHANGED_COPY, LEAVE_COPY, REMOVE_AFTER_COPY, REOPEN_COPY, REPAIR_COPY } from "@/features/exchanges/repair-copy";
import type { OrganiserRepairStatus } from "@/features/exchanges/types";
import { instantFromWallClock } from "@/lib/dates/zoned";

const rawStatus = {
  kind: "rematch",
  people_needing: 1,
  leaver_names: ["Emeka Eze"],
  gift_day: "2026-12-19",
  reopened_until: null,
  remaining_names: [],
};

const status = (over: Partial<OrganiserRepairStatus> = {}): OrganiserRepairStatus => ({
  kind: "rematch",
  peopleNeeding: 1,
  leaverNames: ["Emeka Eze"],
  giftDay: "2026-12-19",
  reopenedUntil: null,
  remainingNames: [],
  ...over,
});

describe("parseRepairStatus (GC-017, GCO-011)", () => {
  it("reads a kind, a count, names and dates", () => {
    expect(parseRepairStatus(rawStatus)).toEqual(status());
  });

  it("reads rematch/redraw/assign rows even though the database leaves remaining_names as SQL NULL for them (regression: this silently hid every repair block except only_two/reopened)", () => {
    for (const kind of ["rematch", "redraw", "assign"] as const) {
      expect(parseRepairStatus({ ...rawStatus, kind, remaining_names: null })).toEqual(status({ kind, remainingNames: [] }));
    }
  });

  it("refuses any key the screen does not know, so no id or pair can ride along (AC-9)", () => {
    expect(parseRepairStatus({ ...rawStatus, receiver_member_id: "x" })).toBeNull();
    expect(parseRepairStatus({ ...rawStatus, email: "a@b.c" })).toBeNull();
    expect(parseRepairStatus({ ...rawStatus, leaver_names: undefined })).toBeNull();
  });

  it("refuses a malformed value", () => {
    expect(parseRepairStatus({ ...rawStatus, kind: "none" })).toBeNull();
    expect(parseRepairStatus({ ...rawStatus, people_needing: -1 })).toBeNull();
    expect(parseRepairStatus({ ...rawStatus, people_needing: 1.5 })).toBeNull();
    expect(parseRepairStatus({ ...rawStatus, gift_day: "soon" })).toBeNull();
    expect(parseRepairStatus({ ...rawStatus, leaver_names: [1] })).toBeNull();
    expect(parseRepairStatus({ ...rawStatus, reopened_until: "nope" })).toBeNull();
    expect(parseRepairStatus(null)).toBeNull();
    expect(parseRepairStatus([rawStatus])).toBeNull();
  });

  it("reads a null remaining_names as none listed, as the database sends it for rematch, redraw and assign", () => {
    expect(parseRepairStatus({ ...rawStatus, kind: "redraw", remaining_names: null })).toEqual(status({ kind: "redraw", remainingNames: [] }));
    expect(parseRepairStatus({ ...rawStatus, remaining_names: "Ada" })).toBeNull();
  });
});

describe("repair wording (boards Org-Repair-*, Org-Reopen-block)", () => {
  it("counts people with 'One person' and '{n} people'", () => {
    expect(peopleNeedText(1)).toBe("One person needs someone new to buy for.");
    expect(peopleNeedText(2)).toBe("2 people need someone new to buy for.");
  });

  it("lists first names, and says 'Someone' with none", () => {
    expect(leaversText(["Emeka Eze"])).toBe("Emeka");
    expect(leaversText(["Emeka Eze", "Bisi Ade"])).toBe("Emeka and Bisi");
    expect(leaversText([])).toBe("Someone");
  });

  it("writes the headline for each kind", () => {
    expect(repairHeadline(status(), "Ada Obi", true)).toBe("Emeka left. One person needs someone new to buy for.");
    expect(repairHeadline(status({ leaverNames: ["Emeka Eze", "Bisi Ade"], peopleNeeding: 2 }), "Ada Obi", true)).toBe(
      "Emeka and Bisi left. 2 people need someone new to buy for.",
    );
    expect(repairHeadline(status({ kind: "redraw" }), "Ada Obi", true)).toBe("Emeka left. Names need to be drawn again.");
    expect(repairHeadline(status({ kind: "assign" }), "Ada Obi", true)).toBe("Emeka left. One person needs someone new to buy for.");
    expect(repairHeadline(status({ kind: "reopened" }), "Ada Obi", true)).toBeNull();
  });

  it("writes 'Only you and {name} are left' for the organiser taking part, and both names when just organising", () => {
    const two = status({ kind: "only_two", remainingNames: ["Ada Obi", "Kemi Bello"] });
    expect(repairHeadline(two, "Ada Obi", true)).toBe("Only you and Kemi are left");
    expect(repairHeadline(two, "Someone Else", false)).toBe("Only Ada and Kemi are left");
  });

  it("removes the viewer from the people left, one entry only", () => {
    expect(otherNames(["Ada Obi", "Kemi Bello"], "Ada Obi", true)).toEqual(["Kemi Bello"]);
    expect(otherNames(["Ada Obi", "Ada Obi"], "Ada Obi", true)).toEqual(["Ada Obi"]);
    expect(otherNames(["Ada Obi", "Kemi Bello"], "Ada Obi", false)).toEqual(["Ada Obi", "Kemi Bello"]);
  });

  it("writes the body and the one action for each kind", () => {
    expect(repairBody(status(), "Sat 19 Dec")).toBe(REPAIR_COPY.rematchBodyOne);
    expect(repairBody(status({ leaverNames: ["A B", "C D"], peopleNeeding: 2 }), "Sat 19 Dec")).toBe(REPAIR_COPY.rematchBodyMany(2));
    expect(repairBody(status({ kind: "redraw" }), "Sat 19 Dec")).toBe(
      "Emeka and their giver had drawn each other, so a quick fix isn't possible. Everyone gets a new draw.",
    );
    expect(repairBody(status({ kind: "assign" }), "Sat 19 Dec")).toContain("Gifts were exchanged on Sat 19 Dec.");
    expect(repairBody(status({ kind: "only_two" }), "")).toContain("Names need at least 3 people.");
    expect(repairBody(status({ kind: "reopened" }), "")).toBeNull();
    expect(repairAction("rematch")).toBe("Fix the pairs…");
    expect(repairAction("redraw")).toBe("Draw all names again…");
    expect(repairAction("assign")).toBe("Give them someone…");
    expect(repairAction("only_two")).toBe("Invite more people…");
    expect(repairAction("reopened")).toBeNull();
  });

  it("keeps the Cancel buttons out of the repair copy: they live in finish-copy (slice 15), and only the only-2-left body mentions cancelling", () => {
    const everything = JSON.stringify([LEAVE_COPY, REPAIR_COPY, REOPEN_COPY, CHANGED_COPY, REMOVE_AFTER_COPY.body("A", null)]);
    expect(everything).not.toMatch(/Cancel exchange/i);
  });

  it("never names an old or new person in the changed-person lines", () => {
    for (const line of [CHANGED_COPY.rowSub, CHANGED_COPY.cardTitle, CHANGED_COPY.cardSub, CHANGED_COPY.revealWaiting, CHANGED_COPY.waitingRowSub]) {
      expect(line).not.toMatch(/\{|\$/);
    }
    expect(CHANGED_COPY.revealBanner("Office Secret Santa")).toBe("Office Secret Santa · Your person has changed.");
  });

  it("uses the board's leave and reopen lines", () => {
    expect(LEAVE_COPY.title("Office Secret Santa")).toBe("Leave Office Secret Santa?");
    expect(LEAVE_COPY.bodyDrawn("Ada")).toContain("Nobody, Ada included, will see who got whom.");
    expect(LEAVE_COPY.toast("Office Secret Santa")).toBe("You left Office Secret Santa.");
    expect(REOPEN_COPY.memberLine("Fri 11 Dec")).toBe("Joining is open again until Fri 11 Dec. Names will be drawn again after that.");
    expect(REOPEN_COPY.toast("Fri 11 Dec", "Kemi")).toBe("Joining is open again until Fri 11 Dec. Kemi was told.");
    expect(REMOVE_AFTER_COPY.body("Emeka", "emeka@example.com")).toContain("Emeka gets a short email at emeka@example.com with no reason given.");
  });
});

describe("repairHint maps only a closed list", () => {
  it("maps the database's hints and hides anything else", () => {
    expect(repairHint("nothing")).toBe("nothing");
    expect(repairHint("none_eligible")).toBe("none_eligible");
    expect(repairHint("past")).toBe("past");
    expect(repairHint("after_gift_day")).toBe("after_gift_day");
    expect(repairHint("event")).toBe("nothing");
    expect(repairHint("few")).toBe("nothing");
    expect(repairHint("complete")).toBe("ended");
    expect(repairHint("cancelled")).toBe("ended");
    expect(repairHint("organiser")).toBe("organiser");
    expect(repairHint("something the database said")).toBe("other");
    expect(repairHint(null)).toBe("other");
    expect(repairHint(undefined)).toBe("other");
  });
});

describe("the reopened join-by (progress item 127, GCO-007)", () => {
  const joinBy = "2026-11-26T18:00:00+00:00";
  const reopened = "2026-12-05T18:00:00+00:00";

  it("is the later of the join-by and the reopened join-by", () => {
    expect(effectiveJoinBy(joinBy, null)).toBe(joinBy);
    expect(effectiveJoinBy(joinBy, reopened)).toBe(reopened);
    expect(effectiveJoinBy(reopened, joinBy)).toBe(reopened);
  });

  it("is open again only while the reopened moment is ahead", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    expect(activeReopen(reopened, now)).toBe(reopened);
    expect(activeReopen(joinBy, now)).toBeNull();
    expect(activeReopen(null, now)).toBeNull();
  });
});

describe("instantFromWallClock", () => {
  it("reads a wall clock in a zone, including one behind and one ahead of UTC", () => {
    expect(instantFromWallClock("2026-12-11", "18:00", "Africa/Lagos")?.toISOString()).toBe("2026-12-11T17:00:00.000Z");
    expect(instantFromWallClock("2026-12-11", "00:00", "America/New_York")?.toISOString()).toBe("2026-12-11T05:00:00.000Z");
    expect(instantFromWallClock("2026-12-11", "09:30", "Asia/Kolkata")?.toISOString()).toBe("2026-12-11T04:00:00.000Z");
  });

  it("settles on a clock-change day", () => {
    // Clocks in New York go forward on 2026-03-08 at 02:00, so 12:00 that day is UTC-4.
    expect(instantFromWallClock("2026-03-08", "12:00", "America/New_York")?.toISOString()).toBe("2026-03-08T16:00:00.000Z");
  });

  it("refuses malformed input", () => {
    expect(instantFromWallClock("12/11/2026", "18:00", "Africa/Lagos")).toBeNull();
    expect(instantFromWallClock("2026-12-11", "6pm", "Africa/Lagos")).toBeNull();
  });
});

describe("the three new Activity kinds (GC-007, GC-017)", () => {
  const raw = (kind: string, subject: string | null = null) => ({
    id: "11111111-1111-4111-8111-111111111111",
    kind,
    exchange_id: "22222222-2222-4222-8222-222222222222",
    exchange_name: "Family Christmas 2026",
    exchange_tint: "clay",
    subject_name: subject,
    created_at: "2026-11-14T17:40:00.123456+00:00",
    is_unread: true,
  });

  it.each(["names_drawn_again", "person_changed", "joining_reopened"])("reads %s with no subject and refuses one with a name", (kind) => {
    expect(parseActivityRows([raw(kind)])?.[0]?.kind).toBe(kind);
    expect(parseActivityRows([raw(kind, "Tolu Bello")])).toBeNull();
  });

  it("words them without naming anyone, and links the two person events to Reveal", () => {
    const now = new Date("2026-11-14T18:00:00Z");
    const item = (kind: ActivityRow["kind"]) => {
      const rows = parseActivityRows([raw(kind)]);
      if (!rows?.[0]) throw new Error("parse");
      return toActivityItem(rows[0], now, "Africa/Lagos");
    };
    expect(item("names_drawn_again").title).toBe("Names are drawn again for Family Christmas 2026.");
    expect(item("names_drawn_again").href).toMatch(/\/reveal$/);
    expect(item("person_changed").title).toBe("Your person has changed in Family Christmas 2026.");
    expect(item("person_changed").href).toMatch(/\/reveal$/);
    expect(item("joining_reopened").title).toBe("Joining is open again for Family Christmas 2026.");
    expect(item("joining_reopened").href).not.toMatch(/reveal/);
  });
});

import { firstName } from "@/features/joining/copy";
import { waitingNames } from "@/features/participants/format";
import { REPAIR_COPY } from "./repair-copy";
import type { OrganiserRepairStatus, RepairKind } from "./types";

// Pure helpers for the repair blocks and sheets (GC-017, GCO-007, GCO-011; slice 14). Nothing here takes or returns a pair:
// the status carries kinds, counts and the names of people who left.

const KINDS: readonly RepairKind[] = ["rematch", "redraw", "assign", "only_two", "reopened"];
const KEYS = ["kind", "people_needing", "leaver_names", "gift_day", "reopened_until", "remaining_names"] as const;

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw);
}

function names(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.every((n) => typeof n === "string" && n.trim() !== "") ? (raw as string[]) : null;
}

// WHY strict, with exact keys: the organiser's repair status is a kind, a count, names and dates. A key the screen does not
// know (a member id, an assignment id, an email) refuses the whole answer, so nothing extra can reach the page (AC-9).
export function parseRepairStatus(raw: unknown): OrganiserRepairStatus | null {
  if (!isRecord(raw) || Object.keys(raw).length !== KEYS.length || !KEYS.every((k) => Object.hasOwn(raw, k))) return null;
  const { kind, people_needing, gift_day, reopened_until } = raw;
  if (typeof kind !== "string" || !(KINDS as readonly string[]).includes(kind)) return null;
  if (typeof people_needing !== "number" || !Number.isInteger(people_needing) || people_needing < 0) return null;
  if (typeof gift_day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(gift_day)) return null;
  if (reopened_until !== null && (typeof reopened_until !== "string" || Number.isNaN(Date.parse(reopened_until)))) return null;
  const leavers = names(raw.leaver_names);
  // WHY remaining_names may be SQL NULL and leaver_names never is: get_repair_status only populates remaining_names for
  // "only_two"/"reopened" (owner Q5); every other kind leaves the column unset. Treat that absence as no names, not a
  // malformed row, or rematch/redraw/assign would always refuse to parse and the organiser would never see the repair.
  const remaining = raw.remaining_names === null ? [] : names(raw.remaining_names);
  if (!leavers || !remaining) return null;
  return {
    kind: kind as RepairKind,
    peopleNeeding: people_needing,
    leaverNames: leavers,
    giftDay: gift_day,
    reopenedUntil: reopened_until,
    remainingNames: remaining,
  };
}

/** "One person needs someone new to buy for." or "3 people need someone new to buy for." */
export function peopleNeedText(n: number): string {
  return n === 1 ? "One person needs someone new to buy for." : `${n} people need someone new to buy for.`;
}

/** "Emeka", "Emeka and Bisi", "Emeka, Bisi and Femi"; "Someone" when the names could not be read. */
export function leaversText(leaverNames: readonly string[]): string {
  return leaverNames.length === 0 ? "Someone" : waitingNames(leaverNames);
}

/**
 * The names of the people still in, without the viewer's own entry (they are "you"). WHY the first match only: two people may share
 * a name, and the viewer is one of them.
 */
export function otherNames(remaining: readonly string[], viewerName: string, takingPart: boolean): string[] {
  if (!takingPart) return [...remaining];
  const i = remaining.indexOf(viewerName);
  return i === -1 ? [...remaining] : [...remaining.slice(0, i), ...remaining.slice(i + 1)];
}

/** The headline of the organiser's "Needs you now" card. Null for reopened (no block, only the banner). */
export function repairHeadline(status: OrganiserRepairStatus, viewerName: string, takingPart: boolean): string | null {
  const who = leaversText(status.leaverNames);
  switch (status.kind) {
    case "rematch":
    case "assign":
      return `${who} left. ${peopleNeedText(status.peopleNeeding)}`;
    case "redraw":
      return REPAIR_COPY.redrawHeadline(who);
    case "only_two": {
      const rest = otherNames(status.remainingNames, viewerName, takingPart);
      const [first, second] = rest.map(firstName);
      const you = takingPart ? "you" : (first ?? "");
      const other = takingPart ? (first ?? "") : (second ?? "");
      return REPAIR_COPY.onlyTwoHeadline(you, other);
    }
    case "reopened":
      return null;
  }
}

/** The body line of the card; `giftDayText` is the day as the viewer reads it ("Sat 19 Dec"). */
export function repairBody(status: OrganiserRepairStatus, giftDayText: string): string | null {
  switch (status.kind) {
    case "rematch":
      return status.leaverNames.length > 1 || status.peopleNeeding > 1
        ? REPAIR_COPY.rematchBodyMany(Math.max(2, status.leaverNames.length))
        : REPAIR_COPY.rematchBodyOne;
    case "redraw":
      return status.leaverNames.length === 1 ? REPAIR_COPY.redrawReasonOne(leaversText(status.leaverNames)) : REPAIR_COPY.redrawReasonMany;
    case "assign":
      return REPAIR_COPY.assignBody(giftDayText);
    case "only_two":
      return REPAIR_COPY.onlyTwoBody;
    case "reopened":
      return null;
  }
}

/** The card's one action label. */
export function repairAction(kind: RepairKind): string | null {
  switch (kind) {
    case "rematch":
      return REPAIR_COPY.rematchAction;
    case "redraw":
      return REPAIR_COPY.redrawAction;
    case "assign":
      return REPAIR_COPY.assignAction;
    case "only_two":
      return REPAIR_COPY.onlyTwoAction;
    case "reopened":
      return null;
  }
}

export type RepairHint = "nothing" | "none_eligible" | "past" | "after_gift_day" | "ended" | "organiser" | "other";

/**
 * The 22023 hint a repair function raises, as the screen's reason. WHY a closed list: an unknown hint reads "other", so a
 * database message can never reach the page.
 */
export function repairHint(hint: string | null | undefined): RepairHint {
  switch (hint) {
    // WHY event and few read "nothing": the page behind the sheet is out of date (the gift day passed, or people left), and
    // refreshing shows the block that matches now.
    case "event":
    case "few":
      return "nothing";
    case "nothing":
    case "none_eligible":
    case "past":
    case "after_gift_day":
    case "organiser":
      return hint;
    case "closed":
    case "cancelled":
    case "complete":
      return "ended";
    default:
      return "other";
  }
}

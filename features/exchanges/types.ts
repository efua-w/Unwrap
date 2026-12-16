import type { ExchangeTint } from "@/components/ui/ExchangeTag";
import type { Database } from "@/lib/supabase/database.types";
import type { BudgetRange } from "@/lib/money/budget";
import type { DrawMode } from "@/lib/validation/exchange";

export type { DrawMode, ExchangeTint };

// The moments of an exchange, as stored (ISO strings). Enough to write every timeline line.
export type Schedule = {
  joinByAt: string;
  drawMode: DrawMode;
  /** Null when the organiser draws names themselves ("When I choose"). */
  drawAt: string | null;
  /** "2026-12-12": a date only, in the organiser's zone, shown as stored to every viewer. */
  giftDay: string;
  approvalRequired: boolean;
};

// One row of Exchanges (GC-008). No invite token, no emails, no other member's data: a count only.
export type ExchangeListItem = Schedule & {
  id: string;
  name: string;
  /** null = no budget (owner decision 2026-12-14). Organiser-only use: whether Home's Nudge action applies. */
  budget: BudgetRange | null;
  tint: ExchangeTint;
  /** True when the viewer started it. */
  isOrganiser: boolean;
  /** False when the viewer organises without taking part. */
  takingPart: boolean;
  /** People in, the viewer included. */
  peopleCount: number;
  createdAt: string;
  /** When the viewer joined (their own membership row). Used for "You joined today." */
  joinedAt: string;
  /** Cancelled or completed: moves to the Past tab. */
  isPast: boolean;
  /** Cancelled (a Past row that reads "Cancelled by {First}." instead of "Complete."). */
  cancelled: boolean;
  /** First name of the organiser who cancelled it (GCO-013, Q5). Null unless cancelled. */
  cancelledByFirst: string | null;
};

// One person in the People section: a first-person-safe name and two flags. WHY no id, email or list
// status: the section shows faces and names only, to every member (GC-013, pair secrecy).
export type PersonLine = { name: string; isOrganiser: boolean; isMe: boolean };

// The viewer's own list in this exchange, as the exchange page shows it (GC-013, GCO-004 S49). The
// function answers about the caller only.
export type OwnListSummary = {
  source: "none" | "wishlist" | "ideas" | "kept";
  name: string | null;
  itemCount: number;
  /** WHY budget-hint-picker-detail: items whose price exceeds the exchange's budget max. 0 when no budget, no max, or source ≠ wishlist. */
  overBudgetCount: number;
};

// The organiser's view of one exchange (GC-013 just started). WHY no token here: the invite token
// travels beside it, to the organiser's invite section only (GCO-004).
export type OrganiserExchange = Schedule & {
  id: string;
  name: string;
  note: string | null;
  budget: BudgetRange | null;
  tint: ExchangeTint;
  takingPart: boolean;
  peopleCount: number;
  createdAt: string;
  /** Calculated status (open, joining_closed, ...). Only "open" has a link worth sharing. */
  isOpen: boolean;
  /** The calculated status (cancelled never reaches here: the page shows the cancelled state instead). Exclusions follows it (GCO-009). */
  state: Database["public"]["Enums"]["exchange_status"];
  /** Open or joining closed: the only states where people can still be approved or removed (GCO-007). */
  canManagePeople: boolean;
  people: PersonLine[];
  /** Null when the organiser is just organising. */
  myList: OwnListSummary | null;
  /** The new join-by while joining is reopened after the draw (GCO-007), else null. In the future only. */
  reopenedUntil: string | null;
};

// The organiser's view of one exchange for the edit form (GCO-010, slice 13). WHY no assignment,
// reservation, invitation token or other-member data: the edit form never shows any of those (pair
// secrecy, core rule). WHY joined separately: this type carries only what the form needs to prefill.
export type ExchangeForEdit = {
  id: string;
  name: string;
  note: string | null;
  budget: BudgetRange | null;
  joinByAt: string;
  drawMode: DrawMode;
  drawAt: string | null;
  giftDay: string;
  /** State at the time of loading, used to decide which fields are editable. */
  state: Database["public"]["Enums"]["exchange_status"];
  /** True while joining is reopened after the draw: the join-by field edits the reopened date (GCO-010, owner Q9). */
  joinByReopened: boolean;
};

// The participant's view of one exchange before the draw (GC-013). WHY no token, emails, user ids or
// anyone else's list status: a member may not read them (plan inv. 8, AC-20..22, AC-24). The only list
// here is the viewer's own.
export type MemberExchange = Schedule & {
  id: string;
  name: string;
  note: string | null;
  budget: BudgetRange | null;
  tint: ExchangeTint;
  organiserName: string;
  people: PersonLine[];
  myList: OwnListSummary;
  /** Before the draw (open, joining_closed), after it (drawn), past the gift day (event_passed) or closed (complete). */
  state: "open" | "joining_closed" | "drawn" | "event_passed" | "complete";
  /** The new join-by while joining is reopened after the draw (GCO-007), else null. In the future only. */
  reopenedUntil: string | null;
};

/**
 * What the organiser may know about a repair (GC-017, GCO-011; get_repair_status). WHY no id, email, giver or receiver: the
 * organiser never reads a pair, so a component cannot be handed one. Names are the people who left; a count is how many givers
 * need someone new.
 *   rematch   one fix pairs the orphaned givers with the orphaned receivers
 *   redraw    no fair fix exists: everyone is drawn again (before the gift day)
 *   assign    after the gift day: a blind assignment
 *   only_two  fewer than 3 people left: reopen joining or cancel
 *   reopened  joining is open again until `reopenedUntil`; no block, only the banner
 */
export type RepairKind = "rematch" | "redraw" | "assign" | "only_two" | "reopened";

export type OrganiserRepairStatus = {
  kind: RepairKind;
  peopleNeeding: number;
  /** Display names of the people who left or were removed since the last full draw. */
  leaverNames: string[];
  /** "2026-12-12": a date only, as stored. */
  giftDay: string;
  /** Only for only_two and reopened. */
  reopenedUntil: string | null;
  /** Display names of everyone taking part now. Only for only_two and reopened: "Only {you} and {name} are left". */
  remainingNames: string[];
};

/**
 * One person the organiser may hand organising to (GCO-014, slice 15). WHY no email field (owner C1, CLAUDE.md): addresses show on
 * Participants only, so the picker cannot be handed one. `memberId` is the membership row, a target only: the database decides who
 * may act.
 */
export type HandOverCandidate = { memberId: string; name: string };

/** What a person sees opening a cancelled exchange (GCO-013, Q12). No id, no email, no pair. */
export type CancelledExchangeView = { exchangeName: string; cancelledByFirst: string };

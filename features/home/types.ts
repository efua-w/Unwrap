import type { ExchangeListItem, OrganiserRepairStatus, PersonLine } from "@/features/exchanges/types";
import type { MyAssignment } from "@/features/draw/types";
import type { MyPendingRequest, ReadinessRow } from "@/features/participants/types";
import type { Database } from "@/lib/supabase/database.types";
import type { OwnerWishlistSummary } from "@/features/wishlists/types";

export type ExchangeStatus = Database["public"]["Enums"]["exchange_status"];

// WHY these fields and no others (CLAUDE.md core rule, GC-006 R1 and R5): Home carries each exchange's public status, the
// viewer's OWN assignment id and flags (never a name), and the organiser's names-only blocks. There is no recipient, pair, giver
// or email field, so a component cannot be handed one.
export type HomeRow = {
  item: ExchangeListItem;
  /** Null when the status could not be read: the row then reads as it would before the draw. */
  state: ExchangeStatus | null;
  /** Names of the people waiting to join. Organiser only; empty otherwise or when the read failed. */
  waiting: string[];
  /** Who is in and who has a wishlist. Organiser of a pre-draw exchange only. */
  readiness: ReadinessRow[] | null;
  /** The organiser's repair status. Organiser of a drawn exchange only. */
  repair: OrganiserRepairStatus | null;
  /** The viewer's own assignment, id and flags. Null for anyone who gives to nobody. */
  assignment: MyAssignment | null;
  /** Whether the viewer has a list attached. Null when not asked or unreadable. */
  hasList: boolean | null;
};

// A past exchange on Home (GC-006 state 10, owner Q1: faces). WHY `people` is PersonLine[] (names and two flags, no id, no email, no
// list status): it is what get_exchange_people answers to any member, and it never says who gives to whom (AC-34).
export type HomePastRow = {
  item: ExchangeListItem;
  /** Null when not asked (any other state of Home) or when the read failed: the row then has no faces. */
  people: PersonLine[] | null;
};

export type HomeSection<T> = { ok: true; value: T } | { ok: false };

export type HomeData = {
  /**
   * `rows` are the active exchanges. `past` holds every past exchange, newest gift day first, for the first-time test and the
   * "only past exchanges" state; its faces are read only in that state (A1 revised, GC-006 state 10).
   */
  exchanges: HomeSection<{ rows: HomeRow[]; past: HomePastRow[] }>;
  requests: MyPendingRequest[];
  wishlists: HomeSection<OwnerWishlistSummary[]>;
};

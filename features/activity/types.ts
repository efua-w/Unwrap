import type { ExchangeTint } from "@/components/ui/ExchangeTag";

// What the Activity screen may carry (GC-006 S09). WHY no user id and no pair field: an event names one
// person and one exchange only, and the type has no room for a giver or a recipient (AC-20).
// names_drawn (slice 10, GC-007) names nobody: its subject is empty and the row says only that names are drawn.
// join_by_reminder, event_reminder and exchange_completed (slice 12, GC-026, GCO-015) name nobody either.
export type ActivityKind =
  | "member_joined"
  | "join_requested"
  | "names_drawn"
  | "join_by_reminder"
  | "event_reminder"
  | "exchange_completed"
  | "details_changed"
  | "names_drawn_again"
  | "person_changed"
  | "joining_reopened"
  | "became_organiser"
  | "organiser_changed";

/** The kinds with no subject: the row says what happened and names no person (a reminder, a draw, a completion). */
// names_drawn_again, person_changed and joining_reopened (slice 14, GC-007, GC-017) name nobody either: a changed person is never named.
export const SUBJECTLESS_KINDS: readonly ActivityKind[] = [
  "names_drawn",
  "join_by_reminder",
  "event_reminder",
  "exchange_completed",
  "details_changed",
  "names_drawn_again",
  "person_changed",
  "joining_reopened",
  // slice 15 (GCO-014): the new organiser is told it is them, with no name. organiser_changed is NOT here: its subject is the new organiser.
  "became_organiser",
];

/** One event as get_my_activity returns it. `createdAt` stays the database's own string so a keyset
 *  cursor built from it keeps its microseconds. */
export type ActivityRow = {
  id: string;
  kind: ActivityKind;
  exchangeId: string;
  exchangeName: string;
  exchangeTint: ExchangeTint;
  /** Empty for the kinds in SUBJECTLESS_KINDS. */
  subjectName: string;
  createdAt: string;
  isUnread: boolean;
};

/** A row ready to show, with its day and time already in the viewer's zone. */
export type ActivityItem = {
  id: string;
  exchangeId: string;
  exchangeName: string;
  exchangeTint: ExchangeTint;
  title: string;
  sub: string;
  /** Where the row goes: the exchange, or Reveal for Names drawn (GC-007). */
  href: string;
  isUnread: boolean;
  /** "2026-11-15" in the viewer's zone: rows with the same key share one day group. */
  dayKey: string;
  /** "Today", "Yesterday" or "Thu 29 Oct". */
  dayLabel: string;
};

export type ActivityDay = { key: string; label: string; items: ActivityItem[] };

/** Where the next older page starts: the last row shown (keyset, never an offset). */
export type ActivityCursor = { beforeAt: string; beforeId: string };

export type ActivityPage = { items: ActivityItem[]; cursor: ActivityCursor | null };

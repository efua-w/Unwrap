import { DRAW_COPY } from "@/features/draw/copy";
import { drawDatePassed } from "@/features/draw/format";
import { formatDay, formatYmdDay, formatYmdDayYear } from "@/lib/dates/format";
import { EXCHANGE_COPY } from "./copy";
import { CANCELLED_COPY } from "./finish-copy";
import { joinedToday, peopleIn } from "./people";
import type { ExchangeListItem } from "./types";

// Moved out of app/(app)/exchanges/page.tsx unchanged so Home reads the same wording (GC-008, GC-006). Pure.
// GC-008: one written sentence per row (boards Exchanges-joined, Exchanges-active). "Names are drawn {date}."
// names the draw day in the viewer's zone; the organiser-draws variants are pending copy. Before the draw
// there are no readiness counts (slice 8), so an organiser's row says how many people are in.
export function rowSub(item: ExchangeListItem, timeZone: string, state: string | undefined): string {
  const copy = EXCHANGE_COPY.list;
  // Board Exchanges-past (slice 12, GCO-015): an exchange that closed by itself or was completed. Slice 15 (GCO-013, Q5): a cancelled one says who
  // cancelled it. WHY not the board's reason sentence: no reason is stored.
  if (item.isPast) {
    if (item.cancelled) return item.cancelledByFirst ? CANCELLED_COPY.pastRow(item.cancelledByFirst) : CANCELLED_COPY.pastRowUnknown;
    return copy.rowComplete(formatYmdDayYear(item.giftDay) ?? "");
  }
  // Board Exchanges-active: "Names are drawn. Gifts on Sat 19 Dec." once names are drawn.
  if (state === "drawn") return DRAW_COPY.rowDrawn(formatYmdDay(item.giftDay) ?? "");
  // WHY no day once the automatic draw's moment has passed (Q6, slice 12): it would name a day behind us, and a member must not
  // learn that the draw failed. Same rule as the exchange page, from the public state and mode only.
  const when = drawDatePassed(state ?? "", item.drawMode)
    ? ""
    : item.drawMode === "at_join_by" && item.drawAt
      ? copy.rowNamesDrawn(formatDay(new Date(item.drawAt), timeZone))
      : item.isOrganiser
        ? copy.rowNamesDrawnManualOrganiser
        : copy.rowNamesDrawnManualMember;
  if (!item.isOrganiser) {
    const line = joinedToday(item.joinedAt, new Date(), timeZone) ? copy.rowJoinedToday(when) : copy.rowJoined(when);
    return line.trim();
  }
  const others = item.peopleCount - 1;
  if (others <= 0) return item.takingPart ? copy.rowOnlyYouTaking : copy.rowOnlyYouOrganising;
  const n = peopleIn(item.takingPart, item.peopleCount);
  return (item.takingPart ? copy.rowCreated(n, when) : copy.rowJustOrganisingPeople(n, when)).trim();
}

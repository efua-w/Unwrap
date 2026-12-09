import { DRAW_COPY } from "@/features/draw/copy";
import { drawDatePassed } from "@/features/draw/format";
import { rowSub } from "@/features/exchanges/row-sub";
import { summariseReadiness } from "@/features/participants/readiness";
import { formatDay, formatShort, formatYmdDay, formatYmdShort } from "@/lib/dates/format";
import { HOME_COPY } from "./copy";
import { isPreDraw } from "./pick";
import type { HomeRow } from "./types";

// Pure row wording for Home's exchanges list (GC-006; boards HomeState-populated and -empty).

/**
 * The sub line. The board lines first; any other state keeps the Exchanges wording (A5), so the two screens never disagree.
 * WHY the assignment is only a flag here: "revealed" picks a sentence, and the line never says who anyone got (R1).
 */
export function homeRowSub(row: HomeRow, timeZone: string): string {
  const { item, state, assignment } = row;
  if (state === "drawn" && item.takingPart && assignment) {
    return assignment.revealed
      ? HOME_COPY.rowKnowWhoGot(formatYmdDay(item.giftDay) ?? "")
      : HOME_COPY.rowNamesDrawn;
  }
  if (item.isOrganiser && isPreDraw(row) && row.readiness) {
    const others = row.readiness.filter((r) => !r.isMe).length;
    if (others >= 1) {
      const s = summariseReadiness(row.readiness);
      return HOME_COPY.rowOrganiseReadiness(s.inCount, s.total);
    }
  }
  return rowSub(item, timeZone, state ?? undefined);
}

/** The date at the end of the row: the gift day once names are drawn, the draw day before an automatic draw, else none (A7). */
export function homeRowTrailing(row: HomeRow, timeZone: string, now: Date): string | undefined {
  const { item, state } = row;
  if (state === "drawn" || state === "event_passed") {
    const day = formatYmdShort(item.giftDay);
    return day ? HOME_COPY.trailingGifts(day) : undefined;
  }
  if (isPreDraw(row) && item.drawMode === "at_join_by" && item.drawAt && !drawDatePassed(state ?? "", item.drawMode)) {
    if (new Date(item.drawAt).getTime() > now.getTime()) return HOME_COPY.trailingDraw(formatShort(new Date(item.drawAt), timeZone));
  }
  return undefined;
}

// Kept so a wishlist card names the day in the same words as the exchange page.
export function listCardSub(row: HomeRow, timeZone: string): string {
  const { item, state } = row;
  const passed = drawDatePassed(state ?? "", item.drawMode);
  return item.drawMode === "at_join_by" && item.drawAt && !passed
    ? DRAW_COPY.cardListSub(DRAW_COPY.cardListWhenDay(formatDay(new Date(item.drawAt), timeZone)))
    : DRAW_COPY.blocked.cardListSubNoDate;
}

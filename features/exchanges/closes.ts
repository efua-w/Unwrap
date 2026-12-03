import { addDays } from "@/lib/dates/calendar";
import { formatYmdDay } from "@/lib/dates/format";

// The day an exchange closes by itself: seven days after the gift day (GCO-015). WHY +7 and not an instant: the close runs at 00:00 the day after,
// in the organiser's zone (gift day + 8), so the last open day is gift day + 7, and the gift day is a date with no zone (boards
// Exchange-Detail-ocomplete, -passed). Pure: the page shows it as "Sat 26 Dec".
export function closesByItselfDay(giftDay: string): string {
  return formatYmdDay(addDays(giftDay, 7)) ?? "";
}

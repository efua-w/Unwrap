import { hourOfHm, wallClockIn } from "@/lib/dates/format";
import { getViewerTimeZone } from "@/lib/dates/timezone";
import { HOME_COPY } from "./copy";

export type GreetingKind = "first" | "returning";

// "Welcome, Amaka." on a first visit; otherwise a time-of-day line in the viewer's own zone (GC-006, owner 2026-12-09).
// Cutoffs (the planner's default, not stated by the owner): morning 00:00 to 11:59, afternoon 12:00 to 17:59, evening 18:00 to 23:59.
//
// WHY (hydration, AC-19): call this ONLY from a Server Component, with the zone from readViewerTimeZone() and the SAME single
// `now` as the date line. Never from a client component or an effect, so React never recomputes the greeting in the browser and
// the server's HTML is the only version. With no cookie (first visit) the server falls back to Africa/Lagos; TimeZoneCookie then
// writes the cookie and calls router.refresh() once per session, the same way the date line already corrects itself. Home reads
// cookies(), so it is dynamic and no cached copy can serve a stale greeting. Do not add suppressHydrationWarning.
// WHY wallClockIn: it asks Intl for hourCycle "h23". `hour12: false` can return "24" at midnight in some engines.
export function greetingFor(now: Date, timeZone: string, name: string, kind: GreetingKind): string {
  if (kind === "first") return HOME_COPY.welcome(name);
  const hour = hourOfHm(wallClockIn(now, getViewerTimeZone(timeZone)).hm) ?? 0;
  if (hour < 12) return HOME_COPY.goodMorning(name);
  if (hour < 18) return HOME_COPY.goodAfternoon(name);
  return HOME_COPY.goodEvening(name);
}

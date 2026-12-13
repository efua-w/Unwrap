import { formatLongDate } from "@/lib/dates/format-long-date";
import { greetingFor } from "../greeting";

// The date line and the greeting (boards HomeState-*). A Server Component on purpose: see greetingFor for why the greeting is never
// computed in the browser (AC-19). The loading state renders it too, so the page does not jump when content arrives.
export function DateGreeting({ now, timeZone, name }: { now: Date; timeZone: string; name: string }) {
  return (
    <div className="flex flex-col gap-4">
      <span className="text-body-xs-semibold text-text-muted">{formatLongDate(now, timeZone)}</span>
      <h1 className="text-heading-1">{greetingFor(now, timeZone, name, "returning")}</h1>
    </div>
  );
}

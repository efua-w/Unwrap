import { wallClockIn } from "./format";

/**
 * The instant at which a zone's wall clock reads `ymd` and `hm` ("2026-12-11", "18:00"), or null when either is malformed.
 * WHY here (GCO-007 reopen): the database takes the new join-by as an instant, and the organiser picks a date in their own
 * zone. The wall clock is corrected against the zone up to three times, which settles on a clock-change day too.
 */
export function instantFromWallClock(ymd: string, hm: string, timeZone: string): Date | null {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  const time = /^(\d{2}):(\d{2})$/.exec(hm);
  if (!date || !time) return null;
  const target = Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3]), Number(time[1]), Number(time[2]));
  if (Number.isNaN(target)) return null;
  let guess = target;
  for (let i = 0; i < 3; i += 1) {
    const shown = wallClockIn(new Date(guess), timeZone);
    const s = /^(\d{4})-(\d{2})-(\d{2})$/.exec(shown.ymd);
    const t = /^(\d{2}):(\d{2})$/.exec(shown.hm);
    if (!s || !t) return null;
    const diff = target - Date.UTC(Number(s[1]), Number(s[2]) - 1, Number(s[3]), Number(t[1]), Number(t[2]));
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

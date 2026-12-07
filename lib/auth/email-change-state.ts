import { isPlausibleEmail } from "./email";

// GC-025: "Enter the code" for a new email keeps the address it was sent to when the person leaves for their email app and comes back, as
// Verify does for sign-in (GC-003). A short-lived httpOnly cookie, the same idea as lib/auth/verify-state.ts. It carries no secret: the code
// itself is never stored. WHY a cookie and not the URL: an address in a URL ends up in history and logs.

export const EMAIL_CHANGE_COOKIE = "uw_email_change";
// WHY 10 minutes: the code works for 10 minutes (otp_expiry), so a longer state would reopen a screen whose code is dead.
export const EMAIL_CHANGE_MAX_AGE_S = 10 * 60;
const CLOCK_SKEW_MS = 5 * 60_000;

export type EmailChangeState = { v: 1; email: string; sentAt: number };

// WHY strict: the cookie is client-controlled. Anything that is not exactly the shape we wrote, or is stale, means "no state".
export function parseEmailChangeState(raw: unknown, now: number): EmailChangeState | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const { v, email, sentAt } = raw as Record<string, unknown>;
  if (v !== 1 || typeof email !== "string" || email !== email.trim().toLowerCase() || !isPlausibleEmail(email)) return null;
  if (typeof sentAt !== "number" || !Number.isFinite(sentAt)) return null;
  if (sentAt > now + CLOCK_SKEW_MS || now - sentAt > EMAIL_CHANGE_MAX_AGE_S * 1000) return null;
  return { v: 1, email, sentAt };
}

export function parseEmailChangeJson(text: string | null | undefined, now: number): EmailChangeState | null {
  if (!text) return null;
  try {
    return parseEmailChangeState(JSON.parse(text) as unknown, now);
  } catch {
    return null;
  }
}

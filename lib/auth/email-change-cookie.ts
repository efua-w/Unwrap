import { cookies } from "next/headers";
import {
  EMAIL_CHANGE_COOKIE,
  EMAIL_CHANGE_MAX_AGE_S,
  parseEmailChangeJson,
  type EmailChangeState,
} from "./email-change-state";

// Server-side access to the email-change cookie. Writing is only possible inside a Server Action.

export async function readEmailChangeCookie(): Promise<EmailChangeState | null> {
  const store = await cookies();
  return parseEmailChangeJson(store.get(EMAIL_CHANGE_COOKIE)?.value, Date.now());
}

export async function writeEmailChangeCookie(state: EmailChangeState): Promise<void> {
  const store = await cookies();
  store.set(EMAIL_CHANGE_COOKIE, JSON.stringify(state), {
    httpOnly: true,
    sameSite: "lax",
    // WHY: Secure only in production, as the verify cookie (Safari and a phone over a LAN address on plain http refuse it).
    secure: process.env.NODE_ENV === "production",
    path: "/profile/account",
    maxAge: EMAIL_CHANGE_MAX_AGE_S,
  });
}

export async function clearEmailChangeCookie(): Promise<void> {
  const store = await cookies();
  store.delete({ name: EMAIL_CHANGE_COOKIE, path: "/profile/account" });
}

import { cookies } from "next/headers";
import { requestHost } from "@/lib/site-origins-server";
import { authCookieDomainFor, hostnameOf } from "@/lib/supabase/cookie-options";
import { JOIN_INTENT_COOKIE, JOIN_INTENT_MAX_AGE_S, joinIntentMatches, joinIntentPath } from "./join-intent";

// Server-side access to the join-intent cookie (see join-intent.ts). Writing is only possible inside a
// Server Action; reading works in a page.

export async function hasJoinIntent(token: string): Promise<boolean> {
  const store = await cookies();
  return joinIntentMatches(store.get(JOIN_INTENT_COOKIE)?.value, token);
}

export async function writeJoinIntent(token: string): Promise<void> {
  const store = await cookies();
  store.set(JOIN_INTENT_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    // WHY: Secure only in production, as the verify cookie (Safari and a phone on a LAN address over http).
    secure: process.env.NODE_ENV === "production",
    // WHY the shared domain (AC-11): it is written on the main domain and read on the app domain.
    // Still SameSite=Strict: the two are the same site.
    domain: authCookieDomainFor(hostnameOf(await requestHost())),
    path: joinIntentPath(token),
    maxAge: JOIN_INTENT_MAX_AGE_S,
  });
}

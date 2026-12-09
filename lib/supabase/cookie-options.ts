import type { CookieOptionsWithName } from "@supabase/ssr";

// WHY a new name (owner decision 2026-12-09): the old host-only sb-<ref>-auth-token cookies can
// never shadow or collide with the shared one. Everyone signs in once more (accepted).
export const AUTH_COOKIE_NAME = "uw-auth";

const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

// WHY the literal read: NEXT_PUBLIC_ variables are inlined into the browser bundle only when written
// out in full. Unset or invalid means host-only cookies (localhost, LAN phone testing).
export function authCookieDomain(raw: string | undefined = process.env.NEXT_PUBLIC_AUTH_COOKIE_DOMAIN): string | undefined {
  if (!raw) return undefined;
  const domain = raw.trim().toLowerCase().replace(/^\./, "");
  return DOMAIN.test(domain) ? domain : undefined;
}

export function hostnameOf(host: string | null): string | null {
  if (!host) return null;
  const h = host.trim().toLowerCase();
  if (h === "") return null;
  if (h.startsWith("[")) {
    const end = h.indexOf("]");
    return end === -1 ? null : h.slice(0, end + 1);
  }
  return h.split(":")[0] || null;
}

// WHY the host guard: if the production value leaks into a deploy preview or localhost, the browser
// would refuse a foreign Domain and sign-in would fail silently. Those hosts stay host-only.
export function authCookieDomainFor(hostname: string | null, raw?: string): string | undefined {
  const domain = raw === undefined ? authCookieDomain() : authCookieDomain(raw);
  if (!domain || !hostname) return undefined;
  const h = hostname.toLowerCase();
  return h === domain || h.endsWith(`.${domain}`) ? domain : undefined;
}

// WHY one shared set for the browser, server and proxy clients: a session cookie written with one
// Domain must be refreshed and cleared with the same one, or log-out would leave a copy behind.
// WHY the optional raw: production callers omit it and keep the literal env read above; tests pass it
// to prove the Domain wiring without touching process.env.
export function authCookieOptions(hostname: string | null, raw?: string): CookieOptionsWithName {
  const domain = authCookieDomainFor(hostname, raw);
  return domain ? { name: AUTH_COOKIE_NAME, domain } : { name: AUTH_COOKIE_NAME };
}

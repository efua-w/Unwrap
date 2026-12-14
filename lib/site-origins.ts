import { DEFAULT_NEXT_PATH } from "@/lib/auth/next-path";

// Two domains, one app (owner decision 2026-12-09): the main website serves Landing, Log in, Sign up
// and Verify; the app domain serves everything else. This module is pure (no next/headers) so the
// routing table can be unit-tested; lib/site-origins-server.ts reads the request.
//
// WHY redirect targets come only from env (AC-4): a Host header, x-forwarded-host or `next` is
// attacker-controlled, so none of them may ever decide the origin a person is sent to.

export type SiteOrigins = { readonly main: string; readonly app: string };

// WHY a closed list: the main site is exactly these pages; every other path belongs to the app.
// WHY /terms and /privacy: legal pages are part of the main website (owner decision 2026-12-14).
export const MAIN_PATHS: ReadonlySet<string> = new Set(["/", "/login", "/signup", "/verify", "/terms", "/privacy"]);

export function parseOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
    return url.origin;
  } catch {
    return null;
  }
}

// WHY the literal property reads: bundlers inline process.env.NAME only when written out in full.
// Null unless both origins are valid and differ: that is single-host mode (localhost, LAN phone
// testing, deploy previews), where nothing is routed by host (AC-6).
export function readSiteOrigins(
  env: Record<string, string | undefined> = { MAIN_ORIGIN: process.env.MAIN_ORIGIN, APP_ORIGIN: process.env.APP_ORIGIN },
): SiteOrigins | null {
  const main = parseOrigin(env.MAIN_ORIGIN);
  const app = parseOrigin(env.APP_ORIGIN);
  if (!main || !app || main === app) return null;
  return { main, app };
}

function stripTrailingSlashes(pathname: string): string {
  const stripped = pathname.replace(/\/+$/, "");
  return stripped === "" ? "/" : stripped;
}

// Exact and case-sensitive, as Next's own routing is.
export function isMainPath(pathname: string): boolean {
  return MAIN_PATHS.has(stripTrailingSlashes(pathname));
}

// The host the request was addressed to: the first x-forwarded-host value, else Host.
export function pickHost(forwardedHost: string | null, host: string | null): string | null {
  const first = forwardedHost?.split(",")[0]?.trim();
  return first ? first : (host?.trim() || null);
}

export function hostRole(host: string | null, origins: SiteOrigins | null): "main" | "app" | null {
  if (!host || !origins) return null;
  const h = host.trim().toLowerCase();
  if (h === new URL(origins.main).host) return "main";
  if (h === new URL(origins.app).host) return "app";
  return null;
}

// WHY (AC-3): any path whose last segment contains a dot is served by whichever host asks:
// favicon.ico, robots.txt, sitemap.xml, Next's generated images. CONSTRAINT: an app route must never
// carry a dot in its last segment, or it stops being host-routed and is served on the wrong domain,
// silently, because the session cookie is shared.
function looksLikeFile(pathname: string): boolean {
  if (pathname.startsWith("/_next/") || pathname.startsWith("/__")) return true;
  const segments = pathname.split("/");
  if (segments.some((s) => s.startsWith("."))) return true;
  const last = segments[segments.length - 1] ?? "";
  return last.includes(".");
}

// The URL to send a request to when it reached the wrong domain, or null to serve it here.
export function hostRedirect(input: {
  method: string;
  host: string | null;
  pathname: string;
  search: string;
  origins: SiteOrigins | null;
}): string | null {
  const { origins } = input;
  if (!origins) return null;
  // WHY GET/HEAD only (AC-3): a redirected Server Action POST would fail Next's Origin/Host check.
  const method = input.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") return null;
  const role = hostRole(input.host, origins);
  if (!role) return null;
  if (looksLikeFile(input.pathname)) return null;

  const main = isMainPath(input.pathname);
  let origin: string;
  if (role === "main" && !main) origin = origins.app;
  else if (role === "app" && main) origin = origins.main;
  else return null;

  const target = origin + input.pathname + input.search;
  // WHY the final proof (AC-4): whatever the path looks like, the result must stay on our own origin.
  try {
    if (new URL(target).origin !== origin) return null;
  } catch {
    return null;
  }
  return target;
}

function isSafePath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") && !/[\u0000-\u001f\u007f]/.test(path);
}

// Absolute URL on the main domain; a bare path in single-host mode or on an unknown host.
export function mainUrl(path: string, host: string | null, origins: SiteOrigins | null): string {
  const safe = isSafePath(path) ? path : "/";
  if (!origins || !hostRole(host, origins)) return safe;
  return origins.main + safe;
}

// Absolute URL on the app domain; a bare path in single-host mode or on an unknown host.
export function appUrl(path: string, host: string | null, origins: SiteOrigins | null): string {
  const safe = isSafePath(path) ? path : DEFAULT_NEXT_PATH;
  if (!origins || !hostRole(host, origins)) return safe;
  return origins.app + safe;
}

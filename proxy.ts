import { NextResponse, type NextRequest } from "next/server";
import { hostRedirect, pickHost, readSiteOrigins } from "@/lib/site-origins";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // WHY first, and skipping the refresh: a request on the wrong domain is only sent on to the right
  // one (the session cookie is shared across both). Inert unless both origins are set (AC-6).
  const target = hostRedirect({
    method: request.method,
    host: pickHost(request.headers.get("x-forwarded-host"), request.headers.get("host")),
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
    origins: readSiteOrigins(),
  });
  if (target) {
    // 307, not 308: browsers cache a 308 permanently.
    const response = NextResponse.redirect(target, 307);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  return updateSession(request);
}

// WHY: static assets and images never carry a session, so the refresh skips them.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};

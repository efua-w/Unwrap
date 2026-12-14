import type { MetadataRoute } from "next";

// WHY two entries: unwrap.ink (the landing domain) is public and should be crawled;
// app.unwrap.ink (the authenticated product) should not appear in search results.
// The meta robots tag in app/(app)/layout.tsx enforces noindex at the page level too.
export default function robots(): MetadataRoute.Robots {
  const main = process.env.MAIN_ORIGIN ?? null;

  return {
    rules: [{ userAgent: "*", allow: "/" }],
    ...(main ? { host: new URL(main).host } : {}),
  };
}
